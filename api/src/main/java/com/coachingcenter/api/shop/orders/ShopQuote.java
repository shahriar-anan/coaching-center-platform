package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/**
 * What a cart costs now (contracts section 4, {@code Quote}). Lines with a problem are shown but left out of the subtotal; checkout
 * refuses while any line has one.
 */
public record ShopQuote(List<Line> lines, BigDecimal subtotal, BigDecimal listTotal, BigDecimal deliveryFee, BigDecimal freeFrom,
		BigDecimal total, boolean codAllowed, boolean pickupAllowed, String codBlockedReason) {

	/** The line is not sold any more: missing, not published, or (for a set) a book of it is gone or not buyable. */
	public static final String GONE = "GONE";

	public static final String OUT_OF_STOCK = "OUT_OF_STOCK";

	public static final String NOT_ENOUGH_STOCK = "NOT_ENOUGH_STOCK";

	/** The line fits the stock alone, but other lines of the cart (a set, or the book on its own) take the last copies. */
	public static final String SHARED_STOCK = "SHARED_STOCK";

	public static final String BLOCKED = "BLOCKED";

	public static final String TOO_MANY_OPEN = "TOO_MANY_OPEN";

	/** {@code unitPrice} and {@code listPrice} are per copy; a set's list price is the sum of its books' list prices. */
	public record Line(UUID bookId, UUID setId, String title, String coverUrl, BigDecimal unitPrice, BigDecimal listPrice, int qty,
			BigDecimal lineTotal, String problem, Integer maxQty) {
	}

}
