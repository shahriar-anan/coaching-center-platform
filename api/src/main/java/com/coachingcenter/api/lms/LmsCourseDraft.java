package com.coachingcenter.api.lms;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * The whole editable course: the live version, or the staged revision waiting for the Master Admin (types.ts {@code LmsCourseDraft}).
 * Stored as JSONB in {@code lms_courses.live_draft} and {@code staged_draft}; read and written through {@link LmsDrafts}.
 */
public record LmsCourseDraft(String titleEn, String titleBn, String summaryEn, String summaryBn, String descriptionEn,
		String descriptionBn, UUID categoryId, String coverUrl, BigDecimal price, Integer discountPercent, Instant discountEndsAt,
		boolean popular, int graceDays, LmsAccessRule access, String whatsappUrl, List<UUID> instructorIds,
		List<LmsPaymentOption> paymentOptions, LmsPdfRef routinePdf, List<LmsSectionDraft> sections, Integer plannedClasses,
		Integer plannedExams, BigDecimal discountAmount) {
}
