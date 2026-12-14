package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** A buyer in the customer list (contracts 3.5). {@code spent} is the paid money less refunds. */
public record ShopCustomerRow(UUID userId, String name, String phone, long orders, BigDecimal spent, long delivered, long returned,
		Instant lastOrderAt, boolean codBlocked) {
}
