package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.UUID;

/** One line of an order, with the title and prices as they were when it was made (contracts section 4, OrderLine). */
public record ShopOrderLine(UUID bookId, UUID setId, String title, String coverUrl, BigDecimal unitPrice, BigDecimal listPrice,
		int qty, BigDecimal lineTotal) {
}
