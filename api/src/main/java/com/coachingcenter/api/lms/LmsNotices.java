package com.coachingcenter.api.lms;

import java.util.List;
import java.util.UUID;

/**
 * The course notices and mail (plan section 12). The course areas call these; the notices area (C) implements them and marks its
 * implementation {@code @Primary}. Each method takes ids, amounts and days only, never an entity. The default, {@link LmsNoticesDefault},
 * writes nothing.
 */
public interface LmsNotices {

	/** A student was enrolled (the enrolment id). */
	void enrolled(UUID enrolmentId);

	/** A payment was received against an enrolment (the payment id). */
	void paymentReceived(UUID paymentId);

	/** A part is due in 3 days (the enrolment id and the part's number). */
	void instalmentDueSoon(UUID enrolmentId, int seq);

	/** A part is due today. */
	void instalmentDueToday(UUID enrolmentId, int seq);

	/** A part is overdue (inside the grace days). */
	void instalmentOverdue(UUID enrolmentId, int seq);

	/** Access was locked for an unpaid part. */
	void locked(UUID enrolmentId);

	/** Access was unlocked after payment. */
	void unlocked(UUID enrolmentId);

	/** Access ends in 7 days. */
	void accessEnding(UUID enrolmentId);

	/** New items opened in a course (once a day, grouped). */
	void newItems(UUID courseId, List<UUID> itemIds);

	/** A student asked a question (the question id). */
	void questionAsked(UUID questionId);

	/** An instructor or admin answered a question (the question id). */
	void questionAnswered(UUID questionId);

	/** An announcement was posted (the announcement id). */
	void announcement(UUID announcementId);

	/** A staff member saved changes to a published course, waiting for the Master Admin (the course id). */
	void courseChangesWaiting(UUID courseId);

	/** A System Admin's office payment waits for the Master Admin to review it (the payment id). */
	void paymentToReview(UUID paymentId);

}
