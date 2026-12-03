package com.coachingcenter.api.lms.money;

import java.util.UUID;

/**
 * What the student asked to buy (contracts section 3): the course, the purpose (FULL, INSTALMENT or BALANCE), the option and
 * the mobile number typed on the payment sheet (null when the account already has one).
 */
public record LmsOrderRequest(UUID courseId, String purpose, UUID optionId, String phone) {

	/** The purposes an order can have. */
	public static final String FULL = "FULL";

	public static final String INSTALMENT = "INSTALMENT";

	public static final String BALANCE = "BALANCE";

	/** A request without a phone. Existing callers keep compiling. */
	public LmsOrderRequest(UUID courseId, String purpose, UUID optionId) {
		this(courseId, purpose, optionId, null);
	}

}
