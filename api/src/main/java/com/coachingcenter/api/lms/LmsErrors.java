package com.coachingcenter.api.lms;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * A course rule refused an action. The answer is 409 {@code LMS_REFUSED}, and the message is {@code courses.errors.<key>}: the web
 * shows the translated text for it, and a new refusal needs its key in the web's {@code courses.ts} errors block (contracts section 2).
 */
public final class LmsErrors {

	private static final String PREFIX = "courses.errors.";

	private LmsErrors() {
	}

	/** Throws the refusal for a key of the {@code errors} block, for example {@code refuse("locked")}. */
	public static ApiException refuse(String key) {
		return new ApiException(ErrorCode.LMS_REFUSED, HttpStatus.CONFLICT, PREFIX + key);
	}

}
