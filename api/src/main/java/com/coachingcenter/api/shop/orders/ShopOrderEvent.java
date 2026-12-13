package com.coachingcenter.api.shop.orders;

import java.time.Instant;

/** One line of an order's history: what happened, the status it reached if any, the note, and who did it (contracts section 4). */
public record ShopOrderEvent(String kind, String status, String note, String byName, Instant at) {
}
