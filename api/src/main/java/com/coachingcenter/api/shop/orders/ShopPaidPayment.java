package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;

/** A payment that went through on an order, for the receipt. */
public record ShopPaidPayment(String purpose, BigDecimal amount, Instant paidAt, String tranId) {
}
