package com.coachingcenter.api.shop;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * A book's stock. A book either has a count ({@code stock_qty}) or a manual in/out flag. Every change of a count goes through
 * {@link #move}, which locks the book, refuses going below zero and writes a {@code shop_stock_moves} row.
 */
@Component
public class ShopStock {

	public static final String IN_STOCK = "IN_STOCK";

	public static final String LOW = "LOW";

	public static final String OUT_OF_STOCK = "OUT_OF_STOCK";

	private final JdbcTemplate jdbc;

	private final ShopSettings settings;

	private final ShopRestock restock;

	private final ShopNotices notices;

	private final Clock clock;

	public ShopStock(JdbcTemplate jdbc, ShopSettings settings, ShopRestock restock, ShopNotices notices, Clock clock) {
		this.jdbc = jdbc;
		this.settings = settings;
		this.restock = restock;
		this.notices = notices;
		this.clock = clock;
	}

	/** {@code IN_STOCK}, {@code LOW} or {@code OUT_OF_STOCK} (contracts section 6). */
	public static String availability(Integer stockQty, boolean manualInStock, Integer lowLevel, int defaultLow) {
		if (stockQty == null) {
			return manualInStock ? IN_STOCK : OUT_OF_STOCK;
		}
		if (stockQty <= 0) {
			return OUT_OF_STOCK;
		}
		return stockQty <= (lowLevel == null ? defaultLow : lowLevel) ? LOW : IN_STOCK;
	}

	public static boolean buyable(Integer stockQty, boolean manualInStock) {
		return stockQty == null ? manualInStock : stockQty > 0;
	}

	/**
	 * Changes a book's count by {@code delta}. {@code reason} is one of the move reasons; {@code START} begins a count at {@code delta}.
	 * A book without a count ignores every other reason. Below zero refuses {@code stockBelowZero}.
	 */
	@Transactional
	public void move(UUID bookId, int delta, String reason, UUID orderId, String note, UUID actorId) {
		move(bookId, delta, reason, orderId, null, note, actorId);
	}

	/**
	 * As {@link #move(UUID, int, String, UUID, String, UUID)}, for a move made by an offline sale or its void.
	 */
	@Transactional
	public void move(UUID bookId, int delta, String reason, UUID orderId, UUID offlineSaleId, String note, UUID actorId) {
		List<Map<String, Object>> rows = jdbc.queryForList(
				"select stock_qty, low_stock_level, status from shop_books where id = ? and deleted_at is null for update", bookId);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		Integer before = (Integer) rows.get(0).get("stock_qty");
		boolean start = "START".equals(reason);
		if (before == null && !start) {
			return;
		}
		int after = start ? delta : before + delta;
		if (after < 0) {
			throw ShopErrors.refuse("stockBelowZero");
		}
		Timestamp now = Timestamp.from(clock.instant());
		jdbc.update("update shop_books set stock_qty = ?, updated_at = ? where id = ?", after, now, bookId);
		jdbc.update("""
				insert into shop_stock_moves (id, book_id, delta, after_qty, reason, order_id, offline_sale_id, note, created_by, created_at)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", UUID.randomUUID(), bookId, delta, after, reason, orderId, offlineSaleId, note, actorId, now);
		if (start || !"PUBLISHED".equals(rows.get(0).get("status"))) {
			return;
		}
		if (before <= 0 && after > 0) {
			restock.bookAvailable(bookId);
		}
		Integer level = (Integer) rows.get(0).get("low_stock_level");
		int low = level == null ? settings.get().lowStockDefault() : level;
		if (after <= low && before > low) {
			notices.lowStock(bookId, after);
		}
		else if (after > low) {
			notices.done(StaffTasks.bookStock(bookId));
		}
	}

	/** Clears the low-stock task when an edit leaves the book without a count, or with a count above its low level. */
	@Transactional
	public void settleLowStock(UUID bookId) {
		Integer low = jdbc.queryForObject(
				"select count(*) from shop_books where id = ? and stock_qty is not null and stock_qty <= coalesce(low_stock_level, ?)",
				Integer.class, bookId, settings.get().lowStockDefault());
		if (low == null || low == 0) {
			notices.done(StaffTasks.bookStock(bookId));
		}
	}

}
