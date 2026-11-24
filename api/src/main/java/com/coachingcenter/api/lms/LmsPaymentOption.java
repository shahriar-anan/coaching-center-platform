package com.coachingcenter.api.lms;

import java.util.List;
import java.util.UUID;

/** An instalment option of a course (types.ts {@code LmsPaymentOption}). */
public record LmsPaymentOption(UUID id, String labelEn, String labelBn, List<LmsOptionPart> parts) {
}
