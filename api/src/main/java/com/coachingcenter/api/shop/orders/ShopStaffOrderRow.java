package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** An order in the staff list (contracts section 4, StaffOrderRow). {@code risky}: the buyer has a returned order, or a COD block matches. */
public record ShopStaffOrderRow(UUID id, String orderNo, Instant createdAt, String status, String buyerName, String phone,
		String district, String deliveryKind, String paymentKind, BigDecimal total, BigDecimal due, int itemCount,
		boolean phoneConfirmed, boolean risky) {
}
