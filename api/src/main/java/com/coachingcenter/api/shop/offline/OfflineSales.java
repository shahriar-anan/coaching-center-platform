package com.coachingcenter.api.shop.offline;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.coachingcenter.api.shop.ShopDeletes;
import com.coachingcenter.api.shop.ShopReturns;

/**
 * The JSON shapes of the offline book sales API (docs/staff-library/PLAN.md section 3.3). Field names are part of the contract with the
 * web pages, so do not rename them.
 */
public final class OfflineSales {

	private OfflineSales() {
	}

	/**
	 * A sale as entered at the counter. {@code soldOn} is text, so a bad date gets a clear field error. {@code saleDiscount} and
	 * {@code courier} are optional: an older client sends neither.
	 */
	public record OfflineSaleInput(String soldOn, String buyerName, String buyerPhone, String paymentMethod, String note,
			List<OfflineLineInput> lines, OfflineDiscountInput saleDiscount, OfflineCourierInput courier) {
	}

	/** A discount on the whole sale: kind PERCENT (0.01 to 100), AMOUNT (taka off) or TOTAL (the new total). Null means none. */
	public record OfflineDiscountInput(String kind, BigDecimal value) {
	}

	/** The courier block of a sale. Null means the sale is not sent by courier. */
	public record OfflineCourierInput(String name, String phone, String district, String area, String addressLine, UUID courierId,
			BigDecimal collectAmount) {
	}

	/** The courier details of a sale as stored. {@code weightGrams} is worked out from the books, null when none has a weight. */
	public record OfflineCourier(String name, String phone, String district, String area, String addressLine, UUID courierId,
			String courierName, BigDecimal collectAmount, Integer weightGrams) {
	}

	/** One line of a sale entered at the counter: a book or a set, its copies and the price charged for one copy. */
	public record OfflineLineInput(UUID bookId, UUID setId, Integer qty, BigDecimal unitPrice) {
	}

	/** The reason for a void. */
	public record OfflineVoidInput(String reason) {
	}

	/** What a delete of a sale would remove: the code, the copies still out (books still in the catalogue), no paid money (offline). */
	public record DeletePreview(String code, List<ShopDeletes.CopiesOut> copies, BigDecimal paidUnrefunded) {
	}

	/**
	 * A sale with its lines, as the detail page and the receipt read it. {@code subtotal} is the sum of the lines; {@code total} is the
	 * subtotal less {@code saleDiscount}. {@code status} is ACTIVE, CANCELLED, PARTLY_RETURNED or RETURNED.
	 */
	public record OfflineSale(UUID id, String saleCode, LocalDate soldOn, String buyerName, String buyerPhone, String paymentMethod,
			String note, BigDecimal listTotal, BigDecimal total, int itemCount, UUID createdById, String createdByName, Instant createdAt,
			Instant voidedAt, String voidedByName, String voidReason, List<OfflineLine> lines, BigDecimal subtotal,
			BigDecimal saleDiscount, BigDecimal saleDiscountPercent, OfflineCourier courier, String status,
			List<ShopReturns.View> returns, BigDecimal refunded) {
	}

	/** One line of a sale, with the title and prices as they were when it was sold. */
	public record OfflineLine(UUID id, UUID bookId, UUID setId, String title, int qty, BigDecimal unitPrice, BigDecimal listPrice,
			BigDecimal lineTotal, int returnedQty) {
	}

	/** A sale as a row of the list. {@code status} is ACTIVE, CANCELLED, PARTLY_RETURNED or RETURNED. */
	public record OfflineSaleRow(UUID id, String saleCode, LocalDate soldOn, String buyerName, String paymentMethod, BigDecimal total,
			int itemCount, String createdByName, boolean voided, String status) {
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
