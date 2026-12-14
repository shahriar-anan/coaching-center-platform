package com.coachingcenter.api.exams;

import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * The areas of a student's notices (N1, docs/notifications/PLAN.md). This is the one place that maps a notice kind to a tab. A kind
 * that no other area claims is an exam notice, so a kind added later lands under {@link #EXAMS} until it is mapped here.
 */
public enum NoticeGroup {

	RESULTS, EXAMS, COURSES, OFFLINE, BOOKS, ANNOUNCEMENTS;

	/** The online scores, and the offline batch results (published and updated), which a student looks for under Results too. */
	private static final Set<String> RESULT_KINDS = Set.of(StudentNoticeWriter.MCQ_SCORE, StudentNoticeWriter.WRITTEN_RESULT,
			"OFFLINE_RESULT_PUBLISHED", "OFFLINE_RESULT_UPDATED");

	private static final Set<String> ANNOUNCEMENT_KINDS = Set.of("ANNOUNCEMENT", "COURSE_ANNOUNCEMENT");

	private static final Set<String> COURSE_KINDS = Set.of("COURSE_ENROLLED", "COURSE_PAYMENT_RECEIVED",
			"COURSE_INSTALMENT_DUE_SOON", "COURSE_INSTALMENT_DUE_TODAY", "COURSE_INSTALMENT_OVERDUE", "COURSE_LOCKED",
			"COURSE_UNLOCKED", "COURSE_ACCESS_ENDING", "COURSE_NEW_ITEM", "COURSE_QA_ANSWERED");

	private static final Set<String> OFFLINE_KINDS = Set.of("ADMISSION_CHANGES_REQUESTED", "ADMISSION_APPROVED",
			"ADMISSION_UPDATED", "ADMISSION_CLOSED", "ADMISSION_JOIN_CODE", "ADMISSION_BATCH_ADDED", "OFFLINE_FEE_RECEIVED",
			"OFFLINE_FEE_VOIDED", "OFFLINE_FEE_DUE_SOON", "OFFLINE_FEE_DUE_TODAY", "OFFLINE_FEE_OVERDUE", "BATCH_ROUTINE_UPDATED");

	private static final Set<String> BOOK_KINDS = Set.of("BOOK_ORDER_CONFIRMED", "BOOK_ORDER_SHIPPED", "BOOK_ORDER_READY",
			"BOOK_ORDER_DELIVERED", "BOOK_ORDER_CANCELLED", "BOOK_BACK_IN_STOCK");

	/** The direct-enrolment money notices (plan section 7). They sit under Exams. */
	private static final Set<String> INSTALLMENT_KINDS = Set.of(StudentNoticeWriter.INSTALLMENT_PAYMENT_RECEIVED,
			StudentNoticeWriter.INSTALLMENT_DUE_SOON, StudentNoticeWriter.INSTALLMENT_OVERDUE,
			StudentNoticeWriter.INSTALLMENT_PAYMENT_VOIDED, StudentNoticeWriter.INSTALLMENT_SCHEDULE_CHANGED);

	public static NoticeGroup of(String kind) {
		for (NoticeGroup group : values()) {
			if (group != EXAMS && group.kinds().contains(kind)) {
				return group;
			}
		}
		return EXAMS;
	}

	/** Whether a kind is one of the direct-enrolment money notices, which carry an {@code installment} block. */
	static boolean isInstallment(String kind) {
		return INSTALLMENT_KINDS.contains(kind);
	}

	/**
	 * The kinds a query names for this tab. Every tab but {@link #EXAMS} names its own kinds. For Exams they are the kinds of all
	 * the other tabs, which Exams excludes with "not in", so every other kind is Exams. The installment kinds are not listed here
	 * on purpose: listing them would hide them from Exams.
	 */
	public Set<String> kinds() {
		return switch (this) {
			case RESULTS -> RESULT_KINDS;
			case ANNOUNCEMENTS -> ANNOUNCEMENT_KINDS;
			case COURSES -> COURSE_KINDS;
			case OFFLINE -> OFFLINE_KINDS;
			case BOOKS -> BOOK_KINDS;
			case EXAMS -> Stream.of(RESULT_KINDS, ANNOUNCEMENT_KINDS, COURSE_KINDS, OFFLINE_KINDS, BOOK_KINDS)
				.flatMap(Set::stream)
				.collect(Collectors.toUnmodifiableSet());
		};
	}

	/** Reads the {@code group} query value. Absent means every notice (null). An unknown value is a validation error. */
	public static NoticeGroup parse(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		try {
			return valueOf(value.trim().toUpperCase(Locale.ROOT));
		}
		catch (IllegalArgumentException exception) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
	}

}
