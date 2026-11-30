package com.coachingcenter.api.lms;

import java.time.Instant;
import java.util.UUID;

/** The exam an exam item points at. The exam keeps its own rules (types.ts {@code LmsExamRef}). */
public record LmsExamRef(UUID id, String scope, String titleEn, String titleBn, String type, Instant liveAt, Instant endAt,
		Integer examCount) {
}
