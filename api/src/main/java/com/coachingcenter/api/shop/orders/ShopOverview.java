package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * The staff overview (contracts {@code Overview}). A book row here carries the fields the overview shows; the full {@code StaffBookRow}
 * is the books page's type.
 */
public record ShopOverview(Sales sales, Sales offlineSales, NeedAction needAction, BigDecimal codDue, List<Book> lowStock, long outOfStock,
		List<TopSeller> topSellers, List<SearchMiss> searchMisses, List<Waiting> waiting) {

	/**
	 * Paid money in the last 1, 7 and 30 Dhaka days (today counts as the first day). For offline sales, {@code orders} is the number of sales.
	 */
	public record Sales(Period today, Period days7, Period days30) {
	}

	public record Period(BigDecimal amount, long orders) {
	}

	public record NeedAction(long placed, long toConfirmByPhone, long toPack, long toShip, long readyForPickup) {
	}

	public record Book(UUID id, String title, String status, String coverUrl, Integer stockQty, boolean manualInStock,
			String availability, long sold30) {
	}

	public record TopSeller(Book book, long units) {
	}

	public record SearchMiss(String query, long count, Instant lastAt) {
	}

	public record Waiting(UUID bookId, String title, long waiting, String availability) {
	}

}
