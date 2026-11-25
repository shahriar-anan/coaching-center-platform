package com.coachingcenter.api.lms.money;

import java.util.UUID;

/** What the student asked to buy (contracts section 3): the course, the purpose (FULL, INSTALMENT or BALANCE) and the option. */
public record LmsOrderRequest(UUID courseId, String purpose, UUID optionId) {

	/** The purposes an order can have. */
	public static final String FULL = "FULL";

	public static final String INSTALMENT = "INSTALMENT";

	public static final String BALANCE = "BALANCE";

}
