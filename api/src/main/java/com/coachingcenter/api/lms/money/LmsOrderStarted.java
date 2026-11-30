package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.util.UUID;

/** An order made; the browser goes to {@code redirectUrl} (the SSLCommerz gateway page). */
public record LmsOrderStarted(UUID orderId, String tranId, BigDecimal amount, String redirectUrl) {
}
