package com.coachingcenter.api.exams;

import java.util.Locale;
import java.util.Set;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * The three tabs of a student's notices (N1). This is the one place that maps a notice kind to a tab. A kind that is not a
 * result or an announcement is an exam notice, so a kind added later lands under {@link #EXAMS} until it is mapped here.
 */
public enum NoticeGroup {

	RESULTS,

	EXAMS,

	ANNOUNCEMENTS;

	/** The online scores, and the offline batch results (published and updated), which a student looks for under Results too. */
	private static final Set<String> RESULT_KINDS = Set.of(StudentNoticeWriter.MCQ_SCORE, StudentNoticeWriter.WRITTEN_RESULT,
			"OFFLINE_RESULT_PUBLISHED", "OFFLINE_RESULT_UPDATED");

	private static final Set<String> ANNOUNCEMENT_KINDS = Set.of("ANNOUNCEMENT", "COURSE_ANNOUNCEMENT");

	/** The direct-enrolment money notices (plan section 7). They sit under Exams. */
	private static final Set<String> INSTALLMENT_KINDS = Set.of(StudentNoticeWriter.INSTALLMENT_PAYMENT_RECEIVED,
			StudentNoticeWriter.INSTALLMENT_DUE_SOON, StudentNoticeWriter.INSTALLMENT_OVERDUE,
			StudentNoticeWriter.INSTALLMENT_PAYMENT_VOIDED, StudentNoticeWriter.INSTALLMENT_SCHEDULE_CHANGED);

	public static NoticeGroup of(String kind) {
		if (RESULT_KINDS.contains(kind)) {
			return RESULTS;
		}
		if (ANNOUNCEMENT_KINDS.contains(kind)) {
			return ANNOUNCEMENTS;
		}
		return EXAMS;
	}

	/** Whether a kind is one of the direct-enrolment money notices, which carry an {@code installment} block. */
	static boolean isInstallment(String kind) {
		return INSTALLMENT_KINDS.contains(kind);
	}

	/**
	 * The kinds a query names for this tab. For {@link #RESULTS} and {@link #ANNOUNCEMENTS} these are the tab's own kinds.
	 * For {@link #EXAMS} they are the kinds of the other two tabs, which Exams excludes with "not in", so every other kind is
	 * Exams. The installment kinds are not listed here on purpose: listing them would hide them from Exams.
	 */
	public Set<String> kinds() {
		return switch (this) {
			case RESULTS -> RESULT_KINDS;
			case ANNOUNCEMENTS -> ANNOUNCEMENT_KINDS;
			case EXAMS -> union(RESULT_KINDS, ANNOUNCEMENT_KINDS);
		};
	}

	private static Set<String> union(Set<String> a, Set<String> b) {
		Set<String> all = new java.util.HashSet<>(a);
		all.addAll(b);
		return Set.copyOf(all);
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
