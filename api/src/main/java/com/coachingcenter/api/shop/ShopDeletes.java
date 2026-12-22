package com.coachingcenter.api.shop;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.ObjectMapper;

/**
 * What every delete of an offline sale or an online order shares (client round, 22 Dec 2026): which copies are still out, the stock
 * moves of the delete, and the snapshot kept for the Master Admin.
 */
@Component
public class ShopDeletes {

	/** A book and the copies of it still out with a sale or an order (book still in the catalogue). */
	public record CopiesOut(UUID bookId, String title, int qty) {
	}

	private final JdbcTemplate jdbc;

	private final ObjectMapper json;

	private final ShopStock stock;

	private final Clock clock;

	public ShopDeletes(JdbcTemplate jdbc, ObjectMapper json, ShopStock stock, Clock clock) {
		this.jdbc = jdbc;
		this.json = json;
		this.stock = stock;
		this.clock = clock;
	}

	/** Copies still out with an offline sale: -sum(delta) of its stock moves per book, books still in the catalogue, qty above 0. */
	@Transactional(readOnly = true)
	public List<CopiesOut> copiesOutForSale(UUID saleId) {
		return copiesOut("offline_sale_id", saleId);
	}

	/** Copies still out with an online order. */
	@Transactional(readOnly = true)
	public List<CopiesOut> copiesOutForOrder(UUID orderId) {
		return copiesOut("order_id", orderId);
	}

	private List<CopiesOut> copiesOut(String column, UUID id) {
		// The column name is fixed in code above, never from input.
		return jdbc.query("""
				select m.book_id, b.title, -sum(m.delta) as qty
				from shop_stock_moves m join shop_books b on b.id = m.book_id and b.deleted_at is null
				where m.%s = ? group by m.book_id, b.title having -sum(m.delta) > 0 order by b.title
				""".formatted(column), (rs, i) -> new CopiesOut(rs.getObject("book_id", UUID.class), rs.getString("title"),
				rs.getInt("qty")), id);
	}

	/**
	 * Writes the stock moves of a delete: restock puts {@code +qty} per book back; otherwise a move of 0 is written so the history
	 * shows the delete. Reason SALE_DELETED or ORDER_DELETED. The link to the sale or order empties when the row is deleted.
	 */
	@Transactional
	public void stockForDelete(List<CopiesOut> copies, boolean restock, boolean offline, UUID recordId, String code, UUID actorId) {
		String reason = offline ? "SALE_DELETED" : "ORDER_DELETED";
		String note = restock ? code + " deleted" : code + " deleted, copies not returned";
		for (CopiesOut copy : copies) {
			stock.move(copy.bookId(), restock ? copy.qty() : 0, reason, offline ? null : recordId, offline ? recordId : null, note,
					actorId);
		}
	}

	/** Saves the snapshot row. {@code snapshot} is any object; it is stored as JSON. */
	@Transactional
	public void snapshot(String kind, UUID recordId, String code, BigDecimal total, boolean stockReturned, Object snapshot,
			UUID actorId) {
		jdbc.update("""
				insert into shop_deleted_records (id, kind, record_id, code, total, stock_returned, snapshot, deleted_by, deleted_at)
				values (?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)
				""", UUID.randomUUID(), kind, recordId, code, total, stockReturned, json.writeValueAsString(snapshot), actorId,
				Timestamp.from(clock.instant()));
	}

}
