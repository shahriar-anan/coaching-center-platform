package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** A buyer's order in the list (contracts section 4, MyOrderRow). {@code itemCount} is the number of copies. */
public record ShopMyOrderRow(UUID id, String orderNo, Instant createdAt, String status, BigDecimal total, BigDecimal due,
		int itemCount, String coverUrl) {
}
