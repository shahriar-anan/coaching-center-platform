package com.coachingcenter.api.staffnotifications;

import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * The areas of the staff notification centre (docs/notifications/PLAN.md). Every kind sits in one area; {@link #OTHER} holds a
 * kind that is not mapped yet, so the counts always add up to the unread total.
 */
public enum StaffNotificationGroup {

	INSTALLMENT, PAY, OFFLINE, COURSES, BOOKSTORE, ACTIVITY, OTHER;

	/** The area of a stored kind. */
	public static StaffNotificationGroup of(String kind) {
		if (kind.startsWith("ACTIVITY_")) {
			return ACTIVITY;
		}
		if (kind.startsWith("INSTALLMENT_")) {
			return INSTALLMENT;
		}
		if (kind.startsWith("ADMISSION_") || kind.startsWith("OFFLINE_") || kind.startsWith("PAYMENT_EDIT_")) {
			return OFFLINE;
		}
		if (kind.startsWith("COURSE_")) {
			return COURSES;
		}
		if (kind.startsWith("BOOK_")) {
			return BOOKSTORE;
		}
		if (kind.startsWith("PAYOUT_") || kind.startsWith("MARKING_") || kind.startsWith("PAYMENT_") || kind.startsWith("SALARY_")
				|| kind.startsWith("EXAM_")) {
			return PAY;
		}
		return OTHER;
	}

	/** The kinds of this area that exist, for a query. Empty for {@link #OTHER} while every kind is mapped. */
	public Set<String> kinds() {
		return Arrays.stream(StaffNotificationKind.values())
			.map(StaffNotificationKind::name)
			.filter(name -> of(name) == this)
			.collect(Collectors.toUnmodifiableSet());
	}

	/** Reads the {@code group} query value. Absent means every notification (null). An unknown value is a validation error. */
	public static StaffNotificationGroup parse(String value) {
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
