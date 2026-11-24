package com.coachingcenter.api.lms;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A section item as staff edit it, and as it is stored inside the course draft (types.ts {@code LmsItemDraft}). {@code videoId} is staff
 * only: students get it from the play endpoint and never otherwise (plan section 8).
 */
public record LmsItemDraft(UUID id, LmsItemKind kind, String titleEn, String titleBn, boolean free, Instant availableFrom,
		String videoSource, String videoId, String thumbnailUrl, Integer durationMinutes, boolean live, String notesEn,
		String notesBn, LmsExamRef exam, LmsPdfRef pdf, List<LmsPdfRef> attachments) {
}
