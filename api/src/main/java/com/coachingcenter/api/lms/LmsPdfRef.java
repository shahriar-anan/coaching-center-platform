package com.coachingcenter.api.lms;

/** A PDF on a course: the routine, a material, or a class attachment (types.ts {@code LmsPdfRef}). */
public record LmsPdfRef(String name, long byteSize, boolean downloadable, String storedName) {
}
