package com.coachingcenter.api.lms.learn;

import java.util.List;

/**
 * The body of {@code POST /api/v1/me/lms/items/{id}/progress} (types.ts {@code LmsProgressReport}): the stretches watched since the last
 * report, in whole seconds as [from, to] pairs, or a manual mark. Either part may be absent.
 */
public record LearnProgressReport(List<List<Integer>> ranges, Boolean done) {
}
