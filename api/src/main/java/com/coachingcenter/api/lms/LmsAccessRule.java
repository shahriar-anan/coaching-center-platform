package com.coachingcenter.api.lms;

import java.time.LocalDate;

/** How long an enrolment lasts (types.ts {@code LmsAccessRule}): {@code endsOn} for FIXED_DATE, {@code days} for DAYS. */
public record LmsAccessRule(LmsAccessKind kind, LocalDate endsOn, Integer days) {
}
