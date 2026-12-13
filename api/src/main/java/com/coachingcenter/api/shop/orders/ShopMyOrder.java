package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** A buyer's order in full (contracts section 4, MyOrder). {@code itemCount} is the number of copies. */
public record ShopMyOrder(UUID id, String orderNo, Instant createdAt, String status, BigDecimal total, BigDecimal due, int itemCount,
		String coverUrl, List<ShopOrderLine> lines, ShopAddress address, String deliveryKind, String paymentKind, BigDecimal subtotal,
		BigDecimal listTotal, BigDecimal deliveryFee, BigDecimal paid, String note, ShopCourierInfo courier,
		List<ShopTimelineStep> timeline, boolean canPay, boolean canCancel, boolean hasReceipt, String cancelReason) {
}
