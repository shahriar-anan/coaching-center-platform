package com.coachingcenter.api.lms.money;

import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.exams.LiveExamCourseGrants;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * The exam grants a course gives (plan section 6, rule 5), replacing the default of the foundation. A paid exam or package item gives
 * its grant at enrolment; a free-in-course exam gives its grant the first time a signed-in student opens it. The enrolment's state
 * decides the rest: locked, ended or revoked revokes the course's grants, open again restores the ones a lock took.
 */
@Service
@Primary
public class LmsExamGrantService implements LmsExamGrants {

	private static final Logger log = LoggerFactory.getLogger(LmsExamGrantService.class);

	/** The scope a package reference carries in the item's exam ref (types.ts {@code LmsExamRef.scope}). */
	static final String PACKAGE = "PACKAGE";

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LiveExamCourseGrants courseGrants;

	private final LmsNotices notices;

	private final LmsAfterCommit afterCommit;

	private final Clock clock;

	public LmsExamGrantService(LmsDrafts drafts, LmsEnrolmentReader enrolments, LiveExamCourseGrants courseGrants,
			LmsNotices notices, LmsAfterCommit afterCommit, Clock clock) {
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.courseGrants = courseGrants;
		this.notices = notices;
		this.afterCommit = afterCommit;
		this.clock = clock;
	}

	/** Every paid exam or package item of the enrolment's course, granted unless the student holds it already. */
	@Override
	@Transactional
	public void grantForEnrolment(UUID enrolmentId) {
		Optional<LmsEnrolmentReader.Enrolment> found = enrolments.byId(enrolmentId);
		if (found.isEmpty() || found.get().revokedAt() != null) {
			return;
		}
		grantPaidItems(found.get(), clock.instant());
	}

	/** A free-in-course exam opened by a signed-in student: its grant, once. The grant has no end, as a free exam has none. */
	@Override
	@Transactional
	public void ensureFreeGrant(UUID studentId, UUID itemId) {
		Optional<LmsDrafts.LiveItem> found = drafts.findLiveItem(itemId);
		if (found.isEmpty()) {
			return;
		}
		LmsItemDraft item = found.get().item();
		if (item.kind() != LmsItemKind.EXAM || !item.free() || item.exam() == null) {
			return;
		}
		Instant now = clock.instant();
		grant(studentId, item.exam(), null, now, null, now);
	}

	/** After a payment, void, refund, revoke or extension: revoke the course's grants when the enrolment is locked, ended or revoked; restore them when it is open. */
	@Override
	@Transactional
	public void sync(UUID enrolmentId) {
		Optional<LmsEnrolmentReader.Enrolment> found = enrolments.byId(enrolmentId);
		if (found.isEmpty()) {
			return;
		}
		Instant now = clock.instant();
		LmsEnrolmentStatus status = enrolments.standingOf(found.get()).status();
		switch (status) {
			case REVOKED -> courseGrants.revoke(enrolmentId, LiveExamCourseGrants.REASON_REVOKED, now);
			case ENDED -> courseGrants.revoke(enrolmentId, LiveExamCourseGrants.REASON_ENDED, now);
			case LOCKED -> courseGrants.revoke(enrolmentId, LiveExamCourseGrants.REASON_LOCKED, now);
			default -> {
				// Open: the grants follow the enrolment's end (an extension), what a lock or an end took comes back, and an exam item
				// added to the course since enrolment gives its grant too.
				Instant end = found.get().accessEndsAt();
				courseGrants.alignEnds(enrolmentId, end);
				int unlocked = courseGrants.restore(enrolmentId, Set.of(LiveExamCourseGrants.REASON_LOCKED), end, now);
				courseGrants.restore(enrolmentId, Set.of(LiveExamCourseGrants.REASON_ENDED), end, now);
				grantPaidItems(found.get(), now);
				if (unlocked > 0) {
					afterCommit.run(() -> notices.unlocked(enrolmentId));
				}
			}
		}
	}

	/** Every paid exam or package item of the enrolment's course, granted unless the student can sit it already. */
	private void grantPaidItems(LmsEnrolmentReader.Enrolment enrolment, Instant now) {
		for (LmsItemDraft item : drafts.liveItems(enrolment.courseId())) {
			if (item.kind() != LmsItemKind.EXAM || item.free() || item.exam() == null
					|| courseGrants.everGranted(enrolment.id(), item.exam().id())) {
				continue;
			}
			grant(enrolment.studentId(), item.exam(), enrolment.id(), now, enrolment.accessEndsAt(), now);
		}
	}

	/** Gives the grant of one exam or package reference of the course; a missing or deleted target is skipped. */
	private void grant(UUID studentId, LmsExamRef ref, UUID enrolmentId, Instant start, Instant accessEndsAt, Instant now) {
		boolean written = PACKAGE.equals(ref.scope())
				? courseGrants.grantPackage(studentId, ref.id(), enrolmentId, start, accessEndsAt, now)
				: courseGrants.grantExam(studentId, ref.id(), enrolmentId, start, accessEndsAt, now);
		if (written) {
			log.info("course grant written scope={} enrolment={}", ref.scope(), enrolmentId);
		}
	}

}
