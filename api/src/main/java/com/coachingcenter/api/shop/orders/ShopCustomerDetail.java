package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** One buyer in full: the customer row fields plus the email and the ten newest orders (contracts {@code CustomerDetail}). */
public record ShopCustomerDetail(UUID userId, String name, String phone, long orders, BigDecimal spent, long delivered, long returned,
		Instant lastOrderAt, boolean codBlocked, String email, List<ShopStaffOrderRow> recent) {
}
