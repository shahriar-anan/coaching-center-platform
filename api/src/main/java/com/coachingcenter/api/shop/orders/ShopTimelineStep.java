package com.coachingcenter.api.shop.orders;

import java.time.Instant;

/** A step of an order's timeline: the status it reached and when (contracts section 4, TimelineStep). */
public record ShopTimelineStep(String status, Instant at) {
}
