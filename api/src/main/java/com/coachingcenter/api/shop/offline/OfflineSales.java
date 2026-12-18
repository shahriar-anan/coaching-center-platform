package com.coachingcenter.api.shop.offline;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The JSON shapes of the offline book sales API (docs/staff-library/PLAN.md section 3.3). Field names are part of the contract with the
 * web pages, so do not rename them.
 */
public final class OfflineSales {

	private OfflineSales() {
	}

	/** A sale as entered at the counter. {@code soldOn} is text, so a bad date gets a clear field error. */
	public record OfflineSaleInput(String soldOn, String buyerName, String buyerPhone, String paymentMethod, String note,
			List<OfflineLineInput> lines) {
	}

	/** One line of a sale entered at the counter: a book or a set, its copies and the price charged for one copy. */
	public record OfflineLineInput(UUID bookId, UUID setId, Integer qty, BigDecimal unitPrice) {
	}

	/** The reason for a void. */
	public record OfflineVoidInput(String reason) {
	}

	/** A sale with its lines, as the detail page and the receipt read it. */
	public record OfflineSale(UUID id, String saleCode, LocalDate soldOn, String buyerName, String buyerPhone, String paymentMethod,
			String note, BigDecimal listTotal, BigDecimal total, int itemCount, UUID createdById, String createdByName, Instant createdAt,
			Instant voidedAt, String voidedByName, String voidReason, List<OfflineLine> lines) {
	}

	/** One line of a sale, with the title and prices as they were when it was sold. */
	public record OfflineLine(UUID id, UUID bookId, UUID setId, String title, int qty, BigDecimal unitPrice, BigDecimal listPrice,
			BigDecimal lineTotal) {
	}

	/** A sale as a row of the list. */
	public record OfflineSaleRow(UUID id, String saleCode, LocalDate soldOn, String buyerName, String paymentMethod, BigDecimal total,
			int itemCount, String createdByName, boolean voided) {
	}

	/** The totals of a list: the count and amount of sales that are not void, and the amount for each payment method. */
	public record OfflineTotals(long count, BigDecimal amount, Map<String, BigDecimal> byMethod) {
	}

	/** One page of the sales list. */
	public record OfflineSalePage(List<OfflineSaleRow> items, int page, int size, long total, OfflineTotals totals) {
	}

	/** The cash taken on one day, by one staff member, for one payment method. Void sales are left out. */
	public record CashRow(LocalDate soldOn, UUID staffId, String staffName, String paymentMethod, long count, BigDecimal amount) {
	}

	/** The price a book or set is sold at now, and how many copies the stock holds (null when the item has no count). */
	public record OfflinePrice(UUID bookId, UUID setId, String title, BigDecimal listPrice, Integer stockQty, boolean counted) {
	}

	/** A staff member who can be picked in a filter. */
	public record StaffName(UUID id, String name) {
	}

}
