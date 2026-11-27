package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** A payment against an enrolment as the student and staff screens read it (types.ts {@code LmsPayment}). */
public record LmsPaymentView(UUID id, UUID enrolmentId, UUID courseId, String courseTitleEn, String courseTitleBn,
		BigDecimal amount, String method, String reference, LocalDate paidOn, String receiptNo, String recordedBy,
		String recordedByRole, String reviewStatus, Instant voidedAt, String voidReason, boolean refund) {
}
