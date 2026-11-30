package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.util.UUID;

/** The student's own order as the result page reads it (contracts section 3). {@code receiptNo} is set once the order is paid. */
public record LmsOrderResult(String tranId, String status, BigDecimal amount, UUID courseId, String courseTitleEn,
		String courseTitleBn, String purpose, String receiptNo) {
}
