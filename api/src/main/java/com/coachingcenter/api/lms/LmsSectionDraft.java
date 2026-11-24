package com.coachingcenter.api.lms;

import java.util.List;
import java.util.UUID;

/** A section of a course draft, with its items in order (types.ts {@code LmsSectionDraft}). */
public record LmsSectionDraft(UUID id, String titleEn, String titleBn, List<LmsItemDraft> items) {
}
