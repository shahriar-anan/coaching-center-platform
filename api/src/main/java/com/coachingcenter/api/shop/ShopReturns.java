package com.coachingcenter.api.shop;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Returns and refunds of an offline sale or an online order (client round, 22 Dec 2026). This class only stores and reads the
 * {@code shop_returns} rows and checks their head; the stock moves, the order status and the audit are the caller's work.
 */
@Component
public class ShopReturns {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	public static final List<String> REASONS = List.of("CUSTOMER_RETURNED", "COURIER_FAILED", "PAYMENT_FAILED", "DAMAGED", "OTHER");

	public static final List<String> METHODS = List.of("CASH", "BKASH", "NAGAD", "CARD", "BANK", "SSLCOMMERZ", "OTHER");

	/** One returned line as stored. Exactly one of bookId/setId. offlineItemId only for offline sales. */
	public record Line(UUID bookId, UUID setId, UUID offlineItemId, String title, int qty, boolean restock) {
	}

	/** A stored return, as the detail pages show it. */
	public record View(UUID id, String reason, String note, BigDecimal refundAmount, String refundMethod, LocalDate refundedOn,
			String byName, Instant at, List<Line> lines) {
	}

	/** What the staff send. Offline: lineId = the offline line id. Online: bookId or setId of the order line. */
	public record ReturnInput(List<ReturnLineInput> lines, String reason, String note, BigDecimal refundAmount, String refundMethod,
			String refundedOn) {
	}

	public record ReturnLineInput(UUID lineId, UUID bookId, UUID setId, int qty, boolean restock) {
	}

	private final JdbcTemplate jdbc;

	private final Clock clock;

	public ShopReturns(JdbcTemplate jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/** Inserts the return and its lines (no stock moves, no checks). Returns the new id. Exactly one of saleId/orderId. */
	@Transactional
	public UUID insert(UUID saleId, UUID orderId, String reason, String note, BigDecimal refundAmount, String refundMethod,
			LocalDate refundedOn, List<Line> lines, UUID actorId) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_returns (id, offline_sale_id, order_id, reason, note, refund_amount, refund_method, refunded_on,
				    created_by, created_at)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, saleId, orderId, reason, note, refundAmount, refundMethod, refundedOn, actorId,
				Timestamp.from(clock.instant()));
		for (Line line : lines) {
			jdbc.update("""
					insert into shop_return_items (id, return_id, book_id, set_id, offline_item_id, title, qty, restock)
					values (?, ?, ?, ?, ?, ?, ?, ?)
					""", UUID.randomUUID(), id, line.bookId(), line.setId(), line.offlineItemId(), line.title(), line.qty(),
					line.restock());
		}
		return id;
	}

	/** The returns of a sale, oldest first. */
	@Transactional(readOnly = true)
	public List<View> forSale(UUID saleId) {
		return views("r.offline_sale_id = ?", saleId);
	}

	/** The returns of an order, oldest first. */
	@Transactional(readOnly = true)
	public List<View> forOrder(UUID orderId) {
		return views("r.order_id = ?", orderId);
	}

	private List<View> views(String where, UUID id) {
		List<Object[]> heads = jdbc.query("""
				select r.id, r.reason, r.note, r.refund_amount, r.refund_method, r.refunded_on, r.created_at,
				    (select ap.full_name from admin_profiles ap where ap.user_id = r.created_by) as by_name
				from shop_returns r where %s order by r.created_at, r.id
				""".formatted(where), (rs, i) -> new Object[] { rs.getObject("id", UUID.class), rs.getString("reason"),
						rs.getString("note"), rs.getBigDecimal("refund_amount"), rs.getString("refund_method"),
						rs.getObject("refunded_on", LocalDate.class), rs.getTimestamp("created_at").toInstant(),
						rs.getString("by_name") },
				id);
		return heads.stream().map(h -> new View((UUID) h[0], (String) h[1], (String) h[2], (BigDecimal) h[3], (String) h[4],
				(LocalDate) h[5], (String) h[7], (Instant) h[6], lines((UUID) h[0]))).toList();
	}

	private List<Line> lines(UUID returnId) {
		return jdbc.query("""
				select book_id, set_id, offline_item_id, title, qty, restock from shop_return_items where return_id = ? order by title, id
				""", (rs, i) -> new Line(rs.getObject("book_id", UUID.class), rs.getObject("set_id", UUID.class),
				rs.getObject("offline_item_id", UUID.class), rs.getString("title"), rs.getInt("qty"), rs.getBoolean("restock")),
				returnId);
	}

	/** Copies already returned, per offline line id. */
	@Transactional(readOnly = true)
	public Map<UUID, Integer> returnedByOfflineItem(UUID saleId) {
		Map<UUID, Integer> out = new HashMap<>();
		jdbc.query("""
				select i.offline_item_id, sum(i.qty) as qty from shop_return_items i join shop_returns r on r.id = i.return_id
				where r.offline_sale_id = ? and i.offline_item_id is not null group by i.offline_item_id
				""", rs -> {
					out.put(rs.getObject("offline_item_id", UUID.class), rs.getInt("qty"));
				}, saleId);
		return out;
	}

	/** Copies already returned on an order, per "B:&lt;bookId&gt;" or "S:&lt;setId&gt;" key. */
	@Transactional(readOnly = true)
	public Map<String, Integer> returnedByOrderLine(UUID orderId) {
		Map<String, Integer> out = new HashMap<>();
		jdbc.query("""
				select i.book_id, i.set_id, sum(i.qty) as qty from shop_return_items i join shop_returns r on r.id = i.return_id
				where r.order_id = ? group by i.book_id, i.set_id
				""", rs -> {
					UUID book = rs.getObject("book_id", UUID.class);
					UUID set = rs.getObject("set_id", UUID.class);
					out.put(book != null ? "B:" + book : "S:" + set, rs.getInt("qty"));
				}, orderId);
		return out;
	}

	/** Refunds already recorded on a sale (sum of refund_amount). */
	@Transactional(readOnly = true)
	public BigDecimal refundedForSale(UUID saleId) {
		return sum("offline_sale_id", saleId);
	}

	/** Refunds already recorded through returns on an order (sum of refund_amount). */
	@Transactional(readOnly = true)
	public BigDecimal refundedForOrder(UUID orderId) {
		return sum("order_id", orderId);
	}

	private BigDecimal sum(String column, UUID id) {
		BigDecimal total = jdbc.queryForObject("select coalesce(sum(refund_amount), 0) from shop_returns where " + column + " = ?",
				BigDecimal.class, id);
		return total == null ? BigDecimal.ZERO : total;
	}

	/**
	 * Checks reason, note (required for OTHER, at most 500), method (required when the amount is above zero) and date (not in the
	 * future, Dhaka). Returns the trimmed note or null.
	 */
	public String checkHead(String reason, String note, BigDecimal refundAmount, String refundMethod, LocalDate refundedOn) {
		if (reason == null || !REASONS.contains(reason)) {
			throw ShopSupport.validation("reason", "Choose a reason.");
		}
		String trimmed = ShopSupport.text(note, "note", 500, "OTHER".equals(reason));
		if (refundAmount == null || refundAmount.signum() < 0 || refundAmount.scale() > 2) {
			throw ShopSupport.validation("refundAmount", "Enter an amount of zero or more, with at most two decimals.");
		}
		if (refundAmount.signum() > 0 && (refundMethod == null || !METHODS.contains(refundMethod))) {
			throw ShopSupport.validation("refundMethod", "Choose how the money was returned.");
		}
		if (refundedOn == null || refundedOn.isAfter(clock.instant().atZone(DHAKA).toLocalDate())) {
			throw ShopSupport.validation("refundedOn", "Choose today or an earlier date.");
		}
		return trimmed;
	}

}
