package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.coachingcenter.api.shop.ShopReturns;

/** One order for the staff, with its lines, events and the actions allowed now for this caller (contracts section 4, StaffOrder). */
public record ShopStaffOrder(UUID id, String orderNo, Instant createdAt, String status, String buyerName, String phone, String district,
		String deliveryKind, String paymentKind, BigDecimal total, BigDecimal due, int itemCount, boolean phoneConfirmed, boolean risky,
		List<ShopOrderLine> lines, ShopAddress address, String note, BigDecimal subtotal, BigDecimal listTotal, BigDecimal deliveryFee,
		BigDecimal paid, ShopCourierInfo courier, List<ShopOrderEvent> events, List<String> nextActions, Instant cashReceivedAt,
		BigDecimal refundAmount, String refundNote, String cancelReason, ShopStaffBuyer buyer, List<ShopReturns.View> returns,
		List<Returnable> returnable, BigDecimal paidOnline) {
}
