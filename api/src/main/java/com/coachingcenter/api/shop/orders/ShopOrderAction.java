package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * A staff step on one order (contracts section 4, OrderAction). Only the fields the kind needs are read; {@code phoneConfirmed} sets the
 * flag, and when it is missing the flag is turned over.
 */
public record ShopOrderAction(String kind, UUID courierId, String trackingCode, String reason, BigDecimal amount, String note,
		ShopAddress address, Boolean phoneConfirmed) {
}
