package com.coachingcenter.api.shop.catalog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopRestock;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.BookRaw;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBookRow;

/**
 * Stock for the staff screens (contracts 3.3): the moves of a counted book, adjustments, the in or out flag of a book without a count,
 * the low and out list, and how many people wait for each book. Every change of a count goes through {@link ShopStock}.
 */
@Service
public class ShopStockService {

	/**
	 * One change of a count, with the count after it. {@code orderNo} is set for a move made by an order; {@code offlineSaleId} and
	 * {@code offlineSaleCode} are set for a move made by an offline sale.
	 */
	public record StockMove(UUID id, UUID bookId, String bookTitle, int delta, int after, String reason, String orderNo, UUID offlineSaleId,
			String offlineSaleCode, String note, String byName, Instant at) {
	}

	/** A book with people waiting for it to be back in stock. */
	public record AlertWaiting(UUID bookId, String title, long waiting, String availability) {
	}

	/** A count change. Received copies are positive, damaged ones negative, and a correction may be either. */
	public record AdjustInput(UUID bookId, int delta, String reason, String note) {
	}

	/** The in or out flag of a book without a count. */
	public record ManualInput(boolean inStock) {
	}

	private static final int PAGE_SIZE = 50;

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopStock stock;

	private final ShopRestock restock;

	private final ShopSettings settings;

	private final ShopBookService books;

	private final ShopBookQueries queries;

	public ShopStockService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopStock stock, ShopRestock restock,
			ShopSettings settings, ShopBookService books, ShopBookQueries queries) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.stock = stock;
		this.restock = restock;
		this.settings = settings;
		this.books = books;
		this.queries = queries;
	}

	/** The moves, newest first, 50 a page. {@code bookId} narrows them to one book. */
	@Transactional(readOnly = true)
	public StaffPage<StockMove> moves(UUID bookId, int page) {
		access.require(Permissions.SHOP_VIEW);
		String where = bookId == null ? "" : " where m.book_id = ?";
		List<Object> args = new ArrayList<>();
		if (bookId != null) {
			args.add(bookId);
		}
		Long total = jdbc.queryForObject("select count(*) from shop_stock_moves m" + where, Long.class, args.toArray());
		List<Object> pageArgs = new ArrayList<>(args);
		int safePage = Math.max(0, page);
		pageArgs.add(PAGE_SIZE);
		pageArgs.add((long) safePage * PAGE_SIZE);
		List<StockMove> items = jdbc.query("""
				select m.id, m.book_id, b.title, m.delta, m.after_qty, m.reason, o.order_code, m.offline_sale_id, os.sale_code, m.note,
				    coalesce((select ap.full_name from admin_profiles ap where ap.user_id = m.created_by),
				        (select sp.full_name from student_profiles sp where sp.user_id = m.created_by)) as full_name, m.created_at
				from shop_stock_moves m
				join shop_books b on b.id = m.book_id
				left join shop_orders o on o.id = m.order_id
				left join shop_offline_sales os on os.id = m.offline_sale_id
				""" + where + " order by m.created_at desc, m.id desc limit ? offset ?", (rs, i) -> move(rs), pageArgs.toArray());
		return StaffPage.of(items, total == null ? 0 : total, safePage, PAGE_SIZE);
	}

	/** Adds or takes copies from a counted book. A book without a count is refused ({@code notCounted}). */
	@Transactional
	public StaffBookRow adjust(AdjustInput input) {
		access.require(Permissions.SHOP_ORDERS);
		if (input == null || input.bookId() == null) {
			throw ShopSupport.validation("bookId", "Choose a book.");
		}
		BookRaw book = books.locked(input.bookId());
		if (book.stockQty() == null) {
			throw ShopErrors.refuse("notCounted");
		}
		String reason = reason(input.reason());
		int delta = input.delta();
		if (delta == 0) {
			throw ShopSupport.validation("delta", "Use a number that is not zero.");
		}
		if ("RECEIVED".equals(reason) && delta < 0) {
			throw ShopSupport.validation("delta", "Received copies are a positive number.");
		}
		if ("DAMAGED".equals(reason) && delta > 0) {
			throw ShopSupport.validation("delta", "Damaged copies are a negative number.");
		}
		if ("LOST".equals(reason) && delta > 0) {
			throw ShopSupport.validation("delta", "Lost copies are a negative number.");
		}
		String note = ShopSupport.text(input.note(), "note", 500, false);
		stock.move(book.id(), delta, reason, null, note, ShopSupport.actorId());
		audit.record("SHOP_STOCK_ADJUSTED", ShopBookService.ENTITY, book.id());
		return queries.row(book.id());
	}

	/** Sets the in or out flag of a book without a count. Going from out to in tells the people waiting, if the book is published. */
	@Transactional
	public StaffBookRow setManual(UUID bookId, ManualInput input) {
		access.require(Permissions.SHOP_ORDERS);
		BookRaw book = books.locked(bookId);
		if (book.stockQty() != null) {
			throw ShopSupport.validation("inStock", "This book has a count, so its stock follows the count.");
		}
		if (input == null) {
			throw ShopSupport.validation("inStock", "Choose in stock or out of stock.");
		}
		if (book.manualInStock() == input.inStock()) {
			return queries.row(bookId);
		}
		jdbc.update("update shop_books set manual_in_stock = ?, updated_by = ?, updated_at = now() where id = ?", input.inStock(),
				ShopSupport.actorId(), bookId);
		if (input.inStock() && ShopBookService.PUBLISHED.equals(book.status())) {
			restock.bookAvailable(bookId);
		}
		audit.record("SHOP_STOCK_MANUAL_CHANGED", ShopBookService.ENTITY, bookId);
		return queries.row(bookId);
	}

	/** Published books that are low or out of stock. */
	@Transactional(readOnly = true)
	public List<StaffBookRow> low() {
		access.require(Permissions.SHOP_VIEW);
		return queries.published().stream().filter(row -> !ShopStock.IN_STOCK.equals(row.availability())).toList();
	}

	/** The books that people wait for, with how many are waiting (not yet told), the most waited first. */
	@Transactional(readOnly = true)
	public List<AlertWaiting> alerts() {
		access.require(Permissions.SHOP_VIEW);
		int lowDefault = settings.get().lowStockDefault();
		return jdbc.query("""
				select b.id, b.title, b.stock_qty, b.manual_in_stock, b.low_stock_level, count(a.user_id) as waiting
				from shop_stock_alerts a join shop_books b on b.id = a.book_id
				where a.notified_at is null and b.deleted_at is null
				group by b.id, b.title, b.stock_qty, b.manual_in_stock, b.low_stock_level
				order by waiting desc, b.title
				""", (rs, i) -> new AlertWaiting(rs.getObject("id", UUID.class), rs.getString("title"), rs.getLong("waiting"),
						ShopStock.availability(rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock"),
								rs.getObject("low_stock_level", Integer.class), lowDefault)));
	}

	private static String reason(String value) {
		String reason = value == null ? "" : value.trim().toUpperCase();
		if (!"RECEIVED".equals(reason) && !"DAMAGED".equals(reason) && !"LOST".equals(reason) && !"CORRECTION".equals(reason)) {
			throw ShopSupport.validation("reason", "Choose received, damaged, lost or correction.");
		}
		return reason;
	}

	private static StockMove move(ResultSet rs) throws SQLException {
		Timestamp at = rs.getTimestamp("created_at");
		return new StockMove(rs.getObject("id", UUID.class), rs.getObject("book_id", UUID.class), rs.getString("title"),
				rs.getInt("delta"), rs.getInt("after_qty"), rs.getString("reason"), rs.getString("order_code"),
				rs.getObject("offline_sale_id", UUID.class), rs.getString("sale_code"), rs.getString("note"), rs.getString("full_name"),
				at == null ? null : at.toInstant());
	}

}
