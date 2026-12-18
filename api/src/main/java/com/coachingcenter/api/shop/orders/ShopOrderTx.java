package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.staffnotifications.StaffTasks;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * The writes of a bookstore order, each in its own transaction, as {@code LmsOrderTx} does for courses: making the order, starting a
 * payment try, the paid step, the buyer's cancel, the expiry, and the stock steps the staff actions share. The paid step locks the order
 * row first and the payment row second, so the return, the IPN and the recheck can come in any order and only the first one writes.
 * Stock is taken only at CONFIRMED.
 */
@Service
class ShopOrderTx {

	private static final Logger log = LoggerFactory.getLogger(ShopOrderTx.class);

	static final String BDT = "BDT";

	/** How long an order waits for its payment before it expires. */
	static final Duration PAYMENT_WINDOW = Duration.ofHours(24);

	static final String AWAITING = "AWAITING_PAYMENT";

	static final String PLACED = "PLACED";

	static final String CONFIRMED = "CONFIRMED";

	static final String CANCELLED = "CANCELLED";

	static final String EXPIRED = "EXPIRED";

	static final String FULL = "FULL";

	static final String DELIVERY_FEE = "DELIVERY_FEE";

	static final String PAID = "PAID";

	private static final String ORDER_ROW = """
			select id, user_id, order_code, status, payment_kind, delivery_fee, total, paid, due, expires_at, recipient_name, phone
			from shop_orders
			""";

	private static final String PAYMENT_ROW = "select tran_id, order_id, purpose, amount, status from shop_payments";

	private final JdbcTemplate jdbc;

	private final ShopStock stock;

	private final ShopNotices notices;

	private final Clock clock;

	ShopOrderTx(JdbcTemplate jdbc, ShopStock stock, ShopNotices notices, Clock clock) {
		this.jdbc = jdbc;
		this.stock = stock;
		this.notices = notices;
		this.clock = clock;
	}

	/** A new order from the checkout. {@code purpose} and {@code amount} are null when nothing is paid online now. */
	record Draft(ShopAddress address, String note, String deliveryKind, String paymentKind, ShopQuote quote, String status,
			String purpose, BigDecimal amount, String orderPrefix) {
	}

	/** An order made, with the payment try for it (tran id null when none). */
	record Placed(UUID orderId, String orderCode, String tranId, BigDecimal amount, String purpose, String recipientName, String phone) {
	}

	/** The order row the steps read. */
	record Row(UUID id, UUID userId, String orderCode, String status, String paymentKind, BigDecimal deliveryFee, BigDecimal total,
			BigDecimal paid, BigDecimal due, Instant expiresAt, String recipientName, String phone) {
	}

	/** A payment row: one SSLCommerz try. */
	record Payment(String tranId, UUID orderId, String purpose, BigDecimal amount, String status) {
	}

	/** The order as the checkout made it, with its first event and its payment try when one is due. */
	@Transactional
	Placed place(UUID userId, Draft draft) {
		Instant now = clock.instant();
		Timestamp stamp = Timestamp.from(now);
		Long number = jdbc.queryForObject("select nextval('shop_order_no_seq')", Long.class);
		UUID orderId = UUID.randomUUID();
		String code = draft.orderPrefix() + "-" + String.format(Locale.ROOT, "%06d", number);
		ShopQuote quote = draft.quote();
		ShopAddress address = draft.address();
		Timestamp expires = AWAITING.equals(draft.status()) ? Timestamp.from(now.plus(PAYMENT_WINDOW)) : null;
		jdbc.update("""
				insert into shop_orders (id, order_no, order_code, user_id, status, delivery_kind, payment_kind, recipient_name, phone,
				    district, area, address_line, note, subtotal, list_total, delivery_fee, total, paid, due, expires_at, created_at, updated_at)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
				""", orderId, number, code, userId, draft.status(), draft.deliveryKind(), draft.paymentKind(), address.recipientName(),
				address.phone(), address.district(), address.area(), address.addressLine(), draft.note(), quote.subtotal(),
				quote.listTotal(), quote.deliveryFee(), quote.total(), quote.total(), expires, stamp, stamp);
		for (ShopQuote.Line line : quote.lines()) {
			jdbc.update("""
					insert into shop_order_items (id, order_id, book_id, set_id, title, unit_price, list_price, qty, line_total)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?)
					""", UUID.randomUUID(), orderId, line.bookId(), line.setId(), line.title(), line.unitPrice(), line.listPrice(),
					line.qty(), line.lineTotal());
		}
		event(orderId, "CREATED", draft.status(), null, userId, now);
		String tranId = null;
		if (draft.purpose() != null) {
			tranId = newTranId();
			insertPayment(orderId, tranId, draft.purpose(), draft.amount(), now);
		}
		if (PLACED.equals(draft.status())) {
			notices.newOrder(orderId);
		}
		return new Placed(orderId, code, tranId, draft.amount(), draft.purpose(), address.recipientName(), address.phone());
	}

	/** A new payment try for an order still awaiting payment and not yet expired. Earlier unfinished tries are cancelled. */
	@Transactional
	Placed retry(UUID userId, UUID orderId, Instant now) {
		Row order = lockOwn(userId, orderId).orElseThrow(ShopSupport::notFound);
		if (!AWAITING.equals(order.status()) || order.expiresAt() == null || !order.expiresAt().isAfter(now)) {
			throw ShopErrors.refuse("statusStep");
		}
		boolean online = "ONLINE".equals(order.paymentKind());
		String purpose = online ? FULL : DELIVERY_FEE;
		BigDecimal amount = online ? order.due() : order.deliveryFee();
		cancelPending(orderId, now);
		String tranId = newTranId();
		insertPayment(orderId, tranId, purpose, amount, now);
		return new Placed(orderId, order.orderCode(), tranId, amount, purpose, order.recipientName(), order.phone());
	}

	/** The buyer's cancel: only while the order is awaiting payment or placed (no stock is taken before CONFIRMED). */
	@Transactional
	void cancel(UUID userId, UUID orderId, Instant now) {
		Row order = lockOwn(userId, orderId).orElseThrow(ShopSupport::notFound);
		if (!AWAITING.equals(order.status()) && !PLACED.equals(order.status())) {
			throw ShopErrors.refuse("cannotCancel");
		}
		setStatus(orderId, CANCELLED, now);
		jdbc.update("update shop_orders set cancel_reason = ? where id = ?", "Cancelled by the buyer", orderId);
		cancelPending(orderId, now);
		event(orderId, "CANCELLED", CANCELLED, "Cancelled by the buyer", userId, now);
		if (order.paid().signum() > 0) {
			event(orderId, "REFUND_DUE", null, "Paid before cancelling: refund by hand on the SSLCommerz panel.", null, now);
		}
	}

	/** Unpaid orders past their payment window become EXPIRED. Each order is checked again under its lock. */
	@Transactional
	int expire(Instant now) {
		List<UUID> ids = jdbc.queryForList(
				"select id from shop_orders where status = 'AWAITING_PAYMENT' and expires_at < ? order by expires_at limit 200",
				UUID.class, Timestamp.from(now));
		int closed = 0;
		for (UUID id : ids) {
			Row order = lockOrder(id).orElse(null);
			if (order != null && AWAITING.equals(order.status()) && order.expiresAt() != null && order.expiresAt().isBefore(now)) {
				setStatus(id, EXPIRED, now);
				cancelPending(id, now);
				event(id, "EXPIRED", EXPIRED, "Not paid in time.", null, now);
				closed++;
			}
		}
		return closed;
	}

	/**
	 * The paid step. A paid payment is left alone, so a replay adds nothing. Otherwise the gateway's answer decides: a valid payment for
	 * this tran id, currency and amount is recorded, the amount is added to the order, and the order moves on. Any other answer marks
	 * the payment FAILED. An unreachable gateway throws, and nothing is written.
	 */
	@Transactional
	void complete(String tranId, LiveExamPaymentGateway.Verification verification, Instant now) {
		Payment found = payment(tranId).orElseThrow(ShopSupport::notFound);
		Row order = lockOrder(found.orderId()).orElseThrow(ShopSupport::notFound);
		Payment payment = lockPayment(tranId).orElseThrow(ShopSupport::notFound);
		if (PAID.equals(payment.status())) {
			return;
		}
		if (verification.outcome() == LiveExamPaymentGateway.Verification.Outcome.UNREACHABLE) {
			throw unavailable();
		}
		if (!matches(payment, verification)) {
			jdbc.update("update shop_payments set status = 'FAILED', updated_at = ? where tran_id = ? and status <> 'PAID'",
					Timestamp.from(now), tranId);
			log.info("bookstore payment rejected tranId={}", tranId);
			return;
		}
		Timestamp stamp = Timestamp.from(now);
		jdbc.update("update shop_payments set status = 'PAID', val_id = ?, method = ?, paid_at = ?, updated_at = ? where tran_id = ?",
				verification.valId(), truncate(verification.paymentChannel(), 64), stamp, stamp, tranId);
		jdbc.update("update shop_orders set paid = paid + ?, due = greatest(due - ?, 0), updated_at = ? where id = ?",
				payment.amount(), payment.amount(), stamp, order.id());
		event(order.id(), "PAID", null, "Payment received: " + payment.amount(), null, now);
		afterPayment(order, payment, now);
		log.info("bookstore payment granted tranId={} order={}", tranId, order.id());
	}

	/** A failed or cancelled answer from the gateway, unless the payment is already settled. */
	@Transactional
	void mark(String tranId, String status, Instant now) {
		jdbc.update("update shop_payments set status = ?, updated_at = ? where tran_id = ? and status = 'PENDING'", status,
				Timestamp.from(now), tranId);
	}

	/** Writes one event on an order (the timeline shows the ones with a status). */
	void event(UUID orderId, String kind, String status, String note, UUID actorId, Instant now) {
		jdbc.update("insert into shop_order_events (id, order_id, kind, status, note, created_by, created_at) values (?, ?, ?, ?, ?, ?, ?)",
				UUID.randomUUID(), orderId, kind, status, note, actorId, Timestamp.from(now));
		if ("REFUND_DUE".equals(kind)) {
			notices.refundDue(orderId);
		}
	}

	/** Sets the status of an order and clears its payment window. */
	void setStatus(UUID orderId, String status, Instant now) {
		jdbc.update("update shop_orders set status = ?, expires_at = null, updated_at = ? where id = ?", status, Timestamp.from(now),
				orderId);
		// The order moved on, so the "new order" task is done. A newly placed order is told about after this call.
		notices.done(StaffTasks.bookOrder(orderId));
	}

	/** Cancels the tries of an order that are still pending. */
	void cancelPending(UUID orderId, Instant now) {
		jdbc.update("update shop_payments set status = 'CANCELLED', updated_at = ? where order_id = ? and status = 'PENDING'",
				Timestamp.from(now), orderId);
	}

	/** The payment by its tran id, or empty. */
	@Transactional(readOnly = true)
	Optional<Payment> payment(String tranId) {
		return payments(PAYMENT_ROW + " where tran_id = ?", tranId);
	}

	/** The order a buyer owns, locked for the write. Another buyer's order is empty. */
	Optional<Row> lockOwn(UUID userId, UUID orderId) {
		return orders(ORDER_ROW + " where id = ? and user_id = ? for update", orderId, userId);
	}

	/** The order, locked for the write. */
	Optional<Row> lockOrder(UUID orderId) {
		return orders(ORDER_ROW + " where id = ? for update", orderId);
	}

	private Optional<Payment> lockPayment(String tranId) {
		return payments(PAYMENT_ROW + " where tran_id = ? for update", tranId);
	}

	/** After a valid payment: the first payment of a COD advance places the order; a full payment confirms it (stock is taken). */
	private void afterPayment(Row order, Payment payment, Instant now) {
		UUID orderId = order.id();
		if (!AWAITING.equals(order.status())) {
			// Only an order that awaits payment expects money: this is a late or a second payment.
			boolean closed = CANCELLED.equals(order.status()) || EXPIRED.equals(order.status());
			event(orderId, "REFUND_DUE", null, (closed ? "Paid after the order was closed" : "Paid a second time")
					+ ": refund by hand on the SSLCommerz panel.", null, now);
			return;
		}
		if (DELIVERY_FEE.equals(payment.purpose())) {
			setStatus(orderId, PLACED, now);
			event(orderId, PLACED, PLACED, "Delivery charge paid; the rest is due on delivery.", null, now);
			notices.newOrder(orderId);
			return;
		}
		Map<UUID, Integer> need = stockNeeds(orderId);
		if (stockShortFor(need)) {
			setStatus(orderId, PLACED, now);
			event(orderId, "STOCK_SHORT", PLACED, "Stock short at payment: confirm once it is back.", null, now);
			notices.newOrder(orderId);
			return;
		}
		takeStock(orderId, need, "ORDER", null);
		setStatus(orderId, CONFIRMED, now);
		event(orderId, CONFIRMED, CONFIRMED, null, null, now);
		notices.orderNotice(orderId, ShopNotices.ORDER_CONFIRMED);
		notices.newOrder(orderId);
	}

	/**
	 * Whether the stock would fall short for these copies: a book that is gone, or fewer copies than needed. A book without a count is
	 * never short. Books are read in id order, under lock, as {@link #takeStock} then writes them.
	 */
	boolean stockShortFor(Map<UUID, Integer> need) {
		boolean lacking = false;
		for (Map.Entry<UUID, Integer> entry : need.entrySet()) {
			List<Integer> counts = jdbc.query("select stock_qty from shop_books where id = ? and deleted_at is null for update",
					(rs, i) -> rs.getObject(1) == null ? null : rs.getInt(1), entry.getKey());
			if (counts.isEmpty() || (counts.get(0) != null && counts.get(0) < entry.getValue())) {
				lacking = true;
			}
		}
		return lacking;
	}

	/** Takes the copies of an order from the stock and marks the order as having taken it. */
	void takeStock(UUID orderId, Map<UUID, Integer> need, String reason, UUID actorId) {
		for (Map.Entry<UUID, Integer> entry : need.entrySet()) {
			stock.move(entry.getKey(), -entry.getValue(), reason, orderId, null, actorId);
		}
		jdbc.update("update shop_orders set stock_taken = true, updated_at = now() where id = ?", orderId);
	}

	/** Gives the copies of an order back to the stock, if they were taken. */
	void giveStock(UUID orderId, String reason, UUID actorId) {
		Boolean taken = jdbc.queryForObject("select stock_taken from shop_orders where id = ?", Boolean.class, orderId);
		if (!Boolean.TRUE.equals(taken)) {
			return;
		}
		// What was really taken, from the stock moves: a set may have changed since. A deleted book takes nothing back.
		jdbc.query("""
				select m.book_id, -sum(m.delta) as qty from shop_stock_moves m
				join shop_books b on b.id = m.book_id and b.deleted_at is null
				where m.order_id = ? group by m.book_id having sum(m.delta) < 0 order by m.book_id
				""", (rs, i) -> Map.entry(rs.getObject("book_id", UUID.class), rs.getInt("qty")), orderId)
			.forEach(line -> stock.move(line.getKey(), line.getValue(), reason, orderId, null, actorId));
		jdbc.update("update shop_orders set stock_taken = false, updated_at = now() where id = ?", orderId);
	}

	/** Copies of each book an order needs: a book line takes its own copies, a set line takes the same from each of its books. */
	Map<UUID, Integer> stockNeeds(UUID orderId) {
		Map<UUID, Integer> need = new TreeMap<>();
		List<Item> items = jdbc.query("select book_id, set_id, qty from shop_order_items where order_id = ?",
				(rs, i) -> new Item(rs.getObject("book_id", UUID.class), rs.getObject("set_id", UUID.class), rs.getInt("qty")), orderId);
		for (Item item : items) {
			if (item.bookId() != null) {
				need.merge(item.bookId(), item.qty(), Integer::sum);
				continue;
			}
			for (UUID bookId : jdbc.queryForList("select book_id from shop_set_books where set_id = ?", UUID.class, item.setId())) {
				need.merge(bookId, item.qty(), Integer::sum);
			}
		}
		return need;
	}

	private void insertPayment(UUID orderId, String tranId, String purpose, BigDecimal amount, Instant now) {
		Timestamp stamp = Timestamp.from(now);
		jdbc.update("""
				insert into shop_payments (id, order_id, tran_id, purpose, amount, status, created_at, updated_at)
				values (?, ?, ?, ?, ?, 'PENDING', ?, ?)
				""", UUID.randomUUID(), orderId, tranId, purpose, amount, stamp, stamp);
	}

	private Optional<Row> orders(String sql, Object... args) {
		List<Row> rows = jdbc.query(sql, (rs, i) -> orderRow(rs), args);
		return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
	}

	private Optional<Payment> payments(String sql, Object... args) {
		List<Payment> rows = jdbc.query(sql, (rs, i) -> new Payment(rs.getString("tran_id"), rs.getObject("order_id", UUID.class),
				rs.getString("purpose"), rs.getBigDecimal("amount"), rs.getString("status")), args);
		return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
	}

	private static Row orderRow(ResultSet rs) throws SQLException {
		Timestamp expires = rs.getTimestamp("expires_at");
		return new Row(rs.getObject("id", UUID.class), rs.getObject("user_id", UUID.class), rs.getString("order_code"),
				rs.getString("status"), rs.getString("payment_kind"), rs.getBigDecimal("delivery_fee"), rs.getBigDecimal("total"),
				rs.getBigDecimal("paid"), rs.getBigDecimal("due"), expires == null ? null : expires.toInstant(),
				rs.getString("recipient_name"), rs.getString("phone"));
	}

	private static boolean matches(Payment payment, LiveExamPaymentGateway.Verification verification) {
		if (verification.outcome() != LiveExamPaymentGateway.Verification.Outcome.VALID) {
			return false;
		}
		if (verification.tranId() == null || !verification.tranId().equals(payment.tranId())) {
			return false;
		}
		String currency = verification.currency() == null ? null : verification.currency().trim();
		if (!BDT.equals(currency)) {
			return false;
		}
		return verification.amount() != null && verification.amount().compareTo(payment.amount()) == 0;
	}

	static String newTranId() {
		return UUID.randomUUID().toString().replace("-", "").substring(0, 30);
	}

	static ApiException unavailable() {
		return new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
				"The payment gateway is unavailable.");
	}

	private static String truncate(String value, int max) {
		return value == null || value.length() <= max ? value : value.substring(0, max);
	}

	private record Item(UUID bookId, UUID setId, int qty) {
	}

}
