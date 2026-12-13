package com.coachingcenter.api.shop;

import java.math.BigDecimal;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Plain JDBC inserts for the bookstore integration tests. Make users with the existing test helpers and pass their ids in. Names get
 * a random suffix, so tests sharing one database don't collide.
 */
public final class ShopTestData {

	private final JdbcTemplate jdbc;

	public ShopTestData(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	public UUID category(String title) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into shop_categories (id, title_en, title_bn) values (?, ?, ?)", id, title + " " + suffix(id), title);
		return id;
	}

	public UUID tag(String title) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into shop_tags (id, title_en, title_bn) values (?, ?, ?)", id, title + " " + suffix(id), title);
		return id;
	}

	public UUID writer(String name) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into shop_writers (id, name_en, name_bn) values (?, ?, ?)", id, name + " " + suffix(id), name);
		return id;
	}

	/** A published book in a new category. {@code stock} null means no count (in stock by the manual flag). */
	public UUID publishedBook(String title, int price, Integer stock) {
		return book(title, price, stock, "PUBLISHED", category("Category"));
	}

	public UUID draftBook(String title, int price) {
		return book(title, price, null, "DRAFT", null);
	}

	public UUID book(String title, int price, Integer stock, String status, UUID categoryId) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_books (id, title, language, category_id, list_price, stock_qty, status, published_at, search_text)
				values (?, ?, 'BN', ?, ?, ?, ?, case when ? = 'PUBLISHED' then now() end, lower(?))
				""", id, title, categoryId, BigDecimal.valueOf(price), stock, status, status, title);
		return id;
	}

	public void writtenBy(UUID bookId, UUID writerId) {
		jdbc.update("insert into shop_book_writers (book_id, writer_id, position) values (?, ?, 0)", bookId, writerId);
	}

	public void tagged(UUID bookId, UUID tagId) {
		jdbc.update("insert into shop_book_tags (book_id, tag_id) values (?, ?)", bookId, tagId);
	}

	/** An order of {@code qty} copies of one book, delivered inside Rajshahi with no fee. {@code paid} amounts follow the status. */
	public UUID order(UUID userId, String status, String paymentKind, UUID bookId, int qty, int unitPrice) {
		UUID id = UUID.randomUUID();
		BigDecimal total = BigDecimal.valueOf((long) unitPrice * qty);
		BigDecimal paid = "ONLINE".equals(paymentKind) && !"AWAITING_PAYMENT".equals(status) ? total : BigDecimal.ZERO;
		jdbc.update("""
				insert into shop_orders (id, order_code, user_id, status, delivery_kind, payment_kind, recipient_name, phone, district,
				    area, address_line, subtotal, list_total, delivery_fee, total, paid, due)
				values (?, ?, ?, ?, 'INSIDE', ?, 'Test Buyer', '01700000009', 'Rajshahi', 'Binodpur', 'Road 1', ?, ?, 0, ?, ?, ?)
				""", id, "T-" + suffix(id), userId, status, paymentKind, total, total, total, paid, total.subtract(paid));
		jdbc.update("""
				insert into shop_order_items (id, order_id, book_id, title, unit_price, list_price, qty, line_total)
				values (?, ?, ?, (select title from shop_books where id = ?), ?, ?, ?, ?)
				""", UUID.randomUUID(), id, bookId, bookId, BigDecimal.valueOf(unitPrice), BigDecimal.valueOf(unitPrice), qty, total);
		return id;
	}

	private static String suffix(UUID id) {
		return id.toString().substring(0, 8);
	}

}
