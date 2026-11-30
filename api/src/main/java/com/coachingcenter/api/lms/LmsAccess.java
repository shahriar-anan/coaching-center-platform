package com.coachingcenter.api.lms;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a student may do with an item now (plan section 6, and {@code itemState} in the preview store). The rule is {@link #itemState};
 * {@link #stateFor} looks up the student's enrolment first. Anyone may see the list; only these states open an item.
 */
@Component
public class LmsAccess {

	private final LmsEnrolmentReader enrolments;

	private final Clock clock;

	public LmsAccess(LmsEnrolmentReader enrolments, Clock clock) {
		this.enrolments = enrolments;
		this.clock = clock;
	}

	/**
	 * The state of an item for a student, or for nobody (anonymous, {@code studentId} null), at this instant. Looks up the student's live
	 * enrolment on the course, if any.
	 */
	@Transactional(readOnly = true)
	public LmsItemState stateFor(UUID courseId, LmsItemDraft item, UUID studentId) {
		if (studentId == null) {
			return itemState(item, null, false, clock.instant());
		}
		LmsStanding.Standing standing = enrolments.liveOf(studentId, courseId).map(enrolments::standingOf).orElse(null);
		return itemState(item, standing, true, clock.instant());
	}

	/** True when the student's enrolment on the course is locked or its access has ended: they read, but cannot post (plan section 10). */
	@Transactional(readOnly = true)
	public boolean lockedOut(UUID courseId, UUID studentId) {
		return enrolments.liveOf(studentId, courseId)
			.map(enrolment -> enrolments.standingOf(enrolment).status())
			.map(status -> status == LmsEnrolmentStatus.LOCKED || status == LmsEnrolmentStatus.ENDED)
			.orElse(false);
	}

	/**
	 * The rule. In order: a dated item not yet open is SOON; a free item is OPEN for a signed-in student and SIGN_IN for anyone else; a
	 * paid item with no enrolment (or a revoked one) is BUY; an enrolment that opens paid items is OPEN; a locked one is OVERDUE; an ended
	 * one is ENDED; anything else is BUY.
	 */
	public static LmsItemState itemState(LmsItemDraft item, LmsStanding.Standing standing, boolean signedIn, Instant now) {
		if (item.availableFrom() != null && item.availableFrom().isAfter(now)) {
			return LmsItemState.SOON;
		}
		if (item.free()) {
			return signedIn ? LmsItemState.OPEN : LmsItemState.SIGN_IN;
		}
		if (standing == null) {
			return LmsItemState.BUY;
		}
		if (LmsStanding.opensPaidItems(standing.status())) {
			return LmsItemState.OPEN;
		}
		if (standing.status() == LmsEnrolmentStatus.LOCKED) {
			return LmsItemState.OVERDUE;
		}
		if (standing.status() == LmsEnrolmentStatus.ENDED) {
			return LmsItemState.ENDED;
		}
		return LmsItemState.BUY;
	}

}
