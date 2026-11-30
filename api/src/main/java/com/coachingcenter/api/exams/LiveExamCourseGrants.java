package com.coachingcenter.api.exams;

import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The exam and package grants a course enrolment makes (plan section 6, rule 5; online courses, M2). A course grant is a
 * {@code COURSE} grant that names the enrolment that made it. It ends with the enrolment, is revoked when the enrolment is locked or
 * ends, and is restored when a locked enrolment opens again (keeping its start). Nothing else is ever touched: only grants with the
 * enrolment's id and source COURSE.
 */
@Service
public class LiveExamCourseGrants {

	/** The reason of a grant a course enrolment gives. */
	public static final String REASON_GRANT = "Course enrolment";

	/** The revoke reason when an unpaid instalment locks the enrolment; the only revoke that restore undoes. */
	public static final String REASON_LOCKED = "course instalment overdue";

	/** The revoke reason when the enrolment's access has ended. */
	public static final String REASON_ENDED = "course access ended";

	/** The revoke reason when the enrolment was revoked. */
	public static final String REASON_REVOKED = "course enrolment revoked";

	private final LiveExamGrantRepository grants;

	private final LiveExamAccess access;

	private final LiveExamRepository exams;

	private final LiveExamModuleRepository modules;

	public LiveExamCourseGrants(LiveExamGrantRepository grants, LiveExamAccess access, LiveExamRepository exams,
			LiveExamModuleRepository modules) {
		this.grants = grants;
		this.access = access;
		this.exams = exams;
		this.modules = modules;
	}

	/** Whether the student can sit the exam now, by any route (a free exam counts). */
	public boolean holdsExam(UUID studentId, UUID examId, Instant now) {
		return exams.findByIdAndDeletedAtIsNull(examId).map(exam -> access.canSit(studentId, exam, now)).orElse(false);
	}

	/** Whether the student holds the package now: granted and not expired. */
	public boolean holdsPackage(UUID studentId, UUID moduleId, Instant now) {
		AccessState state = access.moduleState(studentId, moduleId, now);
		return state.granted() && !state.expired();
	}

	/**
	 * Gives the course's grant for an exam, unless the student can already sit it (then nothing is added and nothing is taken away
	 * later). A run-out grant of the exam is retired first, as a purchase does. Returns whether a grant was written.
	 */
	@Transactional
	public boolean grantExam(UUID studentId, UUID examId, UUID enrolmentId, Instant start, Instant accessEndsAt, Instant now) {
		LiveExam exam = exams.findByIdAndDeletedAtIsNull(examId).orElse(null);
		if (exam == null || access.canSit(studentId, exam, now)) {
			return false;
		}
		access.retireExpiredGrants(studentId, LiveExamOrder.EXAM, null, exam, now, LiveExamAccess.RETIRED);
		insert(studentId, LiveExamOrder.EXAM, null, examId, enrolmentId, start, accessEndsAt);
		return true;
	}

	/** The same for a package. Returns whether a grant was written. */
	@Transactional
	public boolean grantPackage(UUID studentId, UUID moduleId, UUID enrolmentId, Instant start, Instant accessEndsAt, Instant now) {
		if (modules.findByIdAndDeletedAtIsNull(moduleId).isEmpty() || holdsPackage(studentId, moduleId, now)) {
			return false;
		}
		access.retireExpiredGrants(studentId, LiveExamOrder.MODULE, moduleId, null, now, LiveExamAccess.RETIRED);
		insert(studentId, LiveExamOrder.MODULE, moduleId, null, enrolmentId, start, accessEndsAt);
		return true;
	}

	/** Revokes the course's own grants of the enrolment that still give access, with the reason. Returns how many. */
	@Transactional
	public int revoke(UUID enrolmentId, String reason, Instant now) {
		int revoked = 0;
		for (LiveExamGrant grant : grants.findByLmsEnrolmentId(enrolmentId)) {
			if (LiveExamAccess.isCourse(grant) && grant.getRevokedAt() == null) {
				grant.setRevokedAt(now);
				grant.setRevokeReason(reason);
				revoked++;
			}
		}
		// Written now, not at commit, so a read in the same transaction sees the revoke.
		grants.flush();
		return revoked;
	}

	/**
	 * Restores the course's grants that a lock revoked, for an enrolment that is open again. A new grant takes the old start and end, for
	 * each exam or package the student does not hold by another route now. Returns how many were written.
	 */
	@Transactional
	public int restoreLocked(UUID enrolmentId, Instant now) {
		return restore(enrolmentId, Set.of(REASON_LOCKED), null, false, now);
	}

	/**
	 * Restores the course's grants revoked for one of the reasons (a lock, or an access end that was then extended), for an enrolment that
	 * is open again. Each new grant keeps the old start and ends when the enrolment ends now. Returns how many were written.
	 */
	@Transactional
	public int restore(UUID enrolmentId, Set<String> reasons, Instant accessEndsAt, Instant now) {
		return restore(enrolmentId, reasons, accessEndsAt, true, now);
	}

	/**
	 * Moves the end of the enrolment's live course grants to the enrolment's own end, so an extension of the course extends its exams too.
	 * Returns how many grants changed.
	 */
	@Transactional
	public int alignEnds(UUID enrolmentId, Instant accessEndsAt) {
		int changed = 0;
		for (LiveExamGrant grant : grants.findByLmsEnrolmentId(enrolmentId)) {
			if (LiveExamAccess.isCourse(grant) && grant.getRevokedAt() == null
					&& !Objects.equals(grant.getAccessEndsAt(), accessEndsAt)) {
				grant.setAccessEndsAt(accessEndsAt);
				changed++;
			}
		}
		grants.flush();
		return changed;
	}

	private int restore(UUID enrolmentId, Set<String> reasons, Instant newEnd, boolean useNewEnd, Instant now) {
		int restored = 0;
		for (LiveExamGrant old : grants.findByLmsEnrolmentId(enrolmentId)) {
			if (!LiveExamAccess.isCourse(old) || old.getRevokedAt() == null || !reasons.contains(old.getRevokeReason())) {
				continue;
			}
			Instant end = useNewEnd ? newEnd : old.getAccessEndsAt();
			if (end != null && !now.isBefore(end)) {
				continue;
			}
			UUID studentId = old.getStudentId();
			boolean held = old.getExamId() != null
					? grants.existsByStudentIdAndScopeAndExamIdAndRevokedAtIsNull(studentId, LiveExamOrder.EXAM, old.getExamId())
					: grants.existsByStudentIdAndScopeAndModuleIdAndRevokedAtIsNull(studentId, LiveExamOrder.MODULE, old.getModuleId());
			if (held) {
				continue;
			}
			insert(studentId, old.getScope(), old.getModuleId(), old.getExamId(), enrolmentId, old.getCreatedAt(), end);
			restored++;
		}
		return restored;
	}

	/** Whether this enrolment ever granted the exam or package, whatever became of that grant. */
	@Transactional(readOnly = true)
	public boolean everGranted(UUID enrolmentId, UUID targetId) {
		return grants.findByLmsEnrolmentId(enrolmentId).stream()
			.anyMatch(grant -> targetId.equals(grant.getExamId()) || targetId.equals(grant.getModuleId()));
	}

	/** Every grant an enrolment made, revoked or not (for the staff enrolment page and the tests). */
	@Transactional(readOnly = true)
	public List<LiveExamGrant> grantsOf(UUID enrolmentId) {
		return grants.findByLmsEnrolmentId(enrolmentId);
	}

	private void insert(UUID studentId, String scope, UUID moduleId, UUID examId, UUID enrolmentId, Instant start,
			Instant accessEndsAt) {
		LiveExamGrant grant = new LiveExamGrant();
		grant.setId(UUID.randomUUID());
		grant.setStudentId(studentId);
		grant.setScope(scope);
		grant.setModuleId(moduleId);
		grant.setExamId(examId);
		grant.setSource(LiveExamGrant.SOURCE_COURSE);
		grant.setLmsEnrolmentId(enrolmentId);
		grant.setAccessEndsAt(accessEndsAt);
		grant.setReason(REASON_GRANT);
		grant.setCreatedAt(start);
		grants.saveAndFlush(grant);
	}

}
