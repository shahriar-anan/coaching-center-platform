package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.PhoneNumbers;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopReturns;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * One staff step on one order, in its own transaction (so a bulk step can refuse some orders and still change the rest). Each step checks
 * the status it needs, writes its event, sends the buyer's notice where one is due, and writes an audit row {@code SHOP_ORDER_<KIND>}.
 */
@Service
class ShopStaffOrderTx {

	private static final String PLACED = "PLACED";

	private static final String CONFIRMED = "CONFIRMED";

	private static final String PACKED = "PACKED";

	private static final String SHIPPED = "SHIPPED";

	private static final String DELIVERED = "DELIVERED";

	private static final String READY = "READY_FOR_PICKUP";

	private static final String COLLECTED = "COLLECTED";

	private static final String CANCELLED = "CANCELLED";

	private static final String RETURNED = "RETURNED";

	private final JdbcTemplate jdbc;

	private final ShopOrderTx orders;

	private final ShopNotices notices;

	private final AuditRecorder audit;

	private final Clock clock;

	private final ShopSettings settings;

	private final ShopReturns returns;

	private final ShopStock stock;

	ShopStaffOrderTx(JdbcTemplate jdbc, ShopOrderTx orders, ShopNotices notices, AuditRecorder audit, Clock clock, ShopSettings settings,
			ShopReturns returns, ShopStock stock) {
		this.jdbc = jdbc;
		this.orders = orders;
		this.notices = notices;
		this.audit = audit;
		this.clock = clock;
		this.settings = settings;
		this.returns = returns;
		this.stock = stock;
	}

	/** The order's facts the steps read, under its lock. {@code refunded} is the refund column (0 when empty). */
	private record Facts(String status, String deliveryKind, String paymentKind, BigDecimal paid, BigDecimal due, boolean phoneConfirmed,
			UUID courierId, boolean cashed, BigDecimal total, BigDecimal refunded, String code) {

		boolean pickup() {
			return ShopOrderKinds.PICKUP.equals(deliveryKind);
		}

		boolean cod() {
			return ShopOrderKinds.COD.equals(paymentKind);
		}

	}

	/** One line of an order, as a return reads it. Exactly one of bookId/setId. */
	private record OrderItem(UUID bookId, UUID setId, String title, int qty) {

		String key() {
			return bookId != null ? "B:" + bookId : "S:" + setId;
		}

	}

	/** A line of a return: the order line, the copies and whether they go back on the shelf. */
	private record ReturnPlan(OrderItem item, int qty, boolean restock) {
	}

	/** Does one staff step on the order, with its event, notice and audit row. The kind and the permissions are checked by the caller. */
	@Transactional
	void act(UUID orderId, ShopOrderAction input, UUID actorId) {
		Facts facts = facts(orderId).orElseThrow(ShopSupport::notFound);
		Instant now = clock.instant();
		switch (input.kind()) {
			case ShopOrderRules.CONFIRM -> confirm(orderId, facts, actorId, now);
			case ShopOrderRules.PHONE_CONFIRMED -> phoneConfirmed(orderId, facts, input, actorId, now);
			case ShopOrderRules.PACK -> pack(orderId, facts, actorId, now);
			case ShopOrderRules.READY_FOR_PICKUP -> readyForPickup(orderId, facts, actorId, now);
			case "SHIP" -> ship(orderId, facts, input, actorId, now);
			case ShopOrderRules.DELIVER -> deliver(orderId, facts, actorId, now);
			case ShopOrderRules.COLLECT -> collect(orderId, facts, actorId, now);
			case ShopOrderRules.CASH_RECEIVED -> cashReceived(orderId, facts, actorId, now);
			case ShopOrderRules.CANCEL -> cancel(orderId, facts, input, actorId, now);
			case ShopOrderRules.REFUND -> refund(orderId, facts, input, actorId, now);
			case ShopOrderRules.RETURN -> returned(orderId, facts, input, actorId, now);
			case ShopOrderRules.NOTE -> note(orderId, input, actorId, now);
			case ShopOrderRules.ADDRESS -> address(orderId, facts, input, actorId, now);
			default -> throw ShopSupport.validation("kind", "Choose a step.");
		}
		audit.record("SHOP_ORDER_" + input.kind(), "SHOP_ORDER", orderId);
	}

	/**
	 * The bulk ship: only a packed order is shipped. The single step also changes the courier of a shipped order, which a bulk ship must
	 * not do quietly to every shipped order in the selection.
	 */
	@Transactional
	void bulkShip(UUID orderId, UUID courierId, UUID actorId) {
		Facts facts = facts(orderId).orElseThrow(ShopSupport::notFound);
		requireStatus(facts, PACKED);
		act(orderId, new ShopOrderAction("SHIP", courierId, null, null, null, null, null, null), actorId);
	}

	private void confirm(UUID id, Facts facts, UUID actor, Instant now) {
		requireStatus(facts, PLACED);
		Map<UUID, Integer> need = orders.stockNeeds(id);
		if (orders.stockShortFor(need)) {
			throw ShopErrors.refuse("notEnoughStock");
		}
		orders.takeStock(id, need, "ORDER", actor);
		orders.setStatus(id, CONFIRMED, now);
		orders.event(id, ShopOrderRules.CONFIRM, CONFIRMED, null, actor, now);
		notices.orderNotice(id, ShopNotices.ORDER_CONFIRMED);
	}

	private void phoneConfirmed(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		requireStatus(facts, PLACED);
		boolean value = input.phoneConfirmed() != null ? input.phoneConfirmed() : !facts.phoneConfirmed();
		jdbc.update("update shop_orders set phone_confirmed = ?, updated_at = ? where id = ?", value, Timestamp.from(now), id);
		orders.event(id, ShopOrderRules.PHONE_CONFIRMED, null, value ? "Phone confirmed" : "Phone not confirmed", actor, now);
	}

	private void pack(UUID id, Facts facts, UUID actor, Instant now) {
		if (!CONFIRMED.equals(facts.status()) || facts.pickup()) {
			throw ShopErrors.refuse("statusStep");
		}
		orders.setStatus(id, PACKED, now);
		orders.event(id, ShopOrderRules.PACK, PACKED, null, actor, now);
	}

	private void readyForPickup(UUID id, Facts facts, UUID actor, Instant now) {
		if (!CONFIRMED.equals(facts.status()) || !facts.pickup()) {
			throw ShopErrors.refuse("statusStep");
		}
		orders.setStatus(id, READY, now);
		orders.event(id, ShopOrderRules.READY_FOR_PICKUP, READY, null, actor, now);
		notices.orderNotice(id, ShopNotices.ORDER_READY);
	}

	/**
	 * A packed delivery is shipped with a courier (from the step or already set) and an optional tracking code. A shipped delivery takes
	 * a courier or a tracking code later, without a status change.
	 */
	private void ship(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		if (facts.pickup()) {
			throw ShopErrors.refuse("statusStep");
		}
		String tracking = ShopSupport.text(input.trackingCode(), "trackingCode", 100, false);
		if (PACKED.equals(facts.status())) {
			UUID courier = input.courierId() != null ? input.courierId() : facts.courierId();
			if (courier == null) {
				throw ShopErrors.refuse("courierRequired");
			}
			requireActiveCourier(courier);
			setCourier(id, courier, tracking, now);
			orders.setStatus(id, SHIPPED, now);
			orders.event(id, "SHIP", SHIPPED, tracking == null ? null : "Tracking " + tracking, actor, now);
			notices.orderNotice(id, ShopNotices.ORDER_SHIPPED);
			return;
		}
		if (!SHIPPED.equals(facts.status()) || (input.courierId() == null && tracking == null)) {
			throw ShopErrors.refuse("statusStep");
		}
		UUID courier = input.courierId() != null ? input.courierId() : facts.courierId();
		if (input.courierId() != null) {
			requireActiveCourier(input.courierId());
		}
		setCourier(id, courier, tracking, now);
		orders.event(id, "TRACKING", null, "Courier or tracking code updated", actor, now);
	}

	private void deliver(UUID id, Facts facts, UUID actor, Instant now) {
		requireStatus(facts, SHIPPED);
		orders.setStatus(id, DELIVERED, now);
		orders.event(id, ShopOrderRules.DELIVER, DELIVERED, null, actor, now);
		notices.orderNotice(id, ShopNotices.ORDER_DELIVERED);
	}

	/** The pickup is collected: the rest of the price is taken in cash at the centre. */
	private void collect(UUID id, Facts facts, UUID actor, Instant now) {
		if (!READY.equals(facts.status()) || !facts.pickup()) {
			throw ShopErrors.refuse("statusStep");
		}
		BigDecimal due = facts.due();
		receiveCash(id, due, actor, now);
		orders.setStatus(id, COLLECTED, now);
		orders.event(id, ShopOrderRules.COLLECT, COLLECTED, due.signum() > 0 ? "Cash received: " + due : null, actor, now);
	}

	/** Cash for a delivered cash-on-delivery order. */
	private void cashReceived(UUID id, Facts facts, UUID actor, Instant now) {
		if (!DELIVERED.equals(facts.status()) || !facts.cod() || facts.due().signum() <= 0 || facts.cashed()) {
			throw ShopErrors.refuse("statusStep");
		}
		receiveCash(id, facts.due(), actor, now);
		orders.event(id, ShopOrderRules.CASH_RECEIVED, null, "Cash received: " + facts.due(), actor, now);
	}

	private void cancel(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		if (!ShopOrderRules.CANCELLABLE.contains(facts.status())) {
			throw ShopErrors.refuse("statusStep");
		}
		String reason = ShopSupport.text(input.reason(), "reason", 500, true);
		orders.giveStock(id, "CANCEL", actor);
		jdbc.update("update shop_orders set cancel_reason = ?, updated_at = ? where id = ?", reason, Timestamp.from(now), id);
		orders.setStatus(id, CANCELLED, now);
		orders.cancelPending(id, now);
		orders.event(id, ShopOrderRules.CANCEL, CANCELLED, reason, actor, now);
		if (facts.paid().signum() > 0) {
			orders.event(id, "REFUND_DUE", null, "Paid before cancelling: refund by hand on the SSLCommerz panel.", actor, now);
		}
		notices.orderNotice(id, ShopNotices.ORDER_CANCELLED);
	}

	/** Records the amount handed back by hand (it is not sent through the gateway). It is at most what was paid. */
	private void refund(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		boolean closed = CANCELLED.equals(facts.status()) || RETURNED.equals(facts.status()) || "EXPIRED".equals(facts.status());
		if (!(closed || facts.paid().compareTo(facts.total()) > 0) || facts.paid().signum() <= 0) {
			throw ShopErrors.refuse("statusStep");
		}
		BigDecimal amount = input.amount();
		if (amount == null || amount.signum() <= 0) {
			throw ShopSupport.validation("amount", "Use an amount above zero.");
		}
		if (amount.compareTo(facts.paid()) > 0) {
			throw ShopErrors.refuse("refundTooHigh");
		}
		String note = ShopSupport.text(input.note(), "note", 500, true);
		jdbc.update("update shop_orders set refund_amount = ?, refund_note = ?, updated_at = ? where id = ?", amount, note,
				Timestamp.from(now), id);
		orders.event(id, ShopOrderRules.REFUND, facts.status(), "Refund " + amount + ": " + note, actor, now);
		notices.done(StaffTasks.bookRefund(id));
		notices.refundRecorded(id, amount, actor);
	}

	/** The parcel came back: its copies go back to the stock. */
	private void returned(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		if (!SHIPPED.equals(facts.status()) && !DELIVERED.equals(facts.status())) {
			throw ShopErrors.refuse("statusStep");
		}
		String reason = ShopSupport.text(input.reason(), "reason", 500, false);
		orders.giveStock(id, "RETURN", actor);
		orders.setStatus(id, RETURNED, now);
		orders.event(id, ShopOrderRules.RETURN, RETURNED, reason, actor, now);
		if (facts.paid().signum() > 0) {
			orders.event(id, "REFUND_DUE", null, "Returned after payment: refund by hand on the SSLCommerz panel.", actor, now);
		}
		blockAfterReturns(id, actor, now);
	}

	/** After the configured number of returned orders the buyer cannot pay on delivery any more: one block on the account, with the reason. */
	private void blockAfterReturns(UUID id, UUID actor, Instant now) {
		Integer after = settings.get().codBlockAfterReturns();
		if (after == null) {
			return;
		}
		UUID userId = jdbc.queryForObject("select user_id from shop_orders where id = ?", UUID.class, id);
		Integer returned = jdbc.queryForObject("select count(*) from shop_orders where user_id = ? and status = ?", Integer.class, userId, RETURNED);
		Integer blocks = jdbc.queryForObject("select count(*) from shop_cod_blocks where user_id = ? and deleted_at is null", Integer.class, userId);
		if (returned != null && returned >= after && blocks != null && blocks == 0) {
			UUID blockId = UUID.randomUUID();
			jdbc.update("insert into shop_cod_blocks (id, user_id, reason, created_by, created_at) values (?, ?, ?, ?, ?)", blockId, userId,
					"returned orders", actor, Timestamp.from(now));
			audit.record("SHOP_COD_BLOCK_CREATED", "SHOP_COD_BLOCK", blockId);
		}
	}

	/**
	 * Copies back and/or a refund on an online order (contracts 3.6), under the order's lock. Copies come back only from a shipped or
	 * delivered order. Each copy goes back on the shelf, or is written off (it comes back and leaves as damaged, so the count is the same).
	 * A refund adds to the order's refund column. When every copy is back, the order becomes RETURNED.
	 */
	@Transactional
	void returnItems(UUID orderId, ShopReturns.ReturnInput input, UUID actorId) {
		Facts facts = facts(orderId).orElseThrow(ShopSupport::notFound);
		Instant now = clock.instant();
		List<ShopReturns.ReturnLineInput> asked = (input.lines() == null ? List.<ShopReturns.ReturnLineInput>of() : input.lines())
			.stream()
			.filter(line -> line != null && line.qty() > 0)
			.toList();
		LocalDate day = returnDate(input.refundedOn());
		String note = returns.checkHead(input.reason(), input.note(), input.refundAmount(), input.refundMethod(), day);
		BigDecimal refund = input.refundAmount();
		boolean shippedOrDelivered = SHIPPED.equals(facts.status()) || DELIVERED.equals(facts.status())
				|| COLLECTED.equals(facts.status());
		List<OrderItem> items = orderItems(orderId);
		Map<String, Integer> back = returns.returnedByOrderLine(orderId);
		// Lines are matched by book or set. An order that lists one book on two lines cannot be matched: refused.
		boolean oneLinePerBook = items.stream().map(OrderItem::key).distinct().count() == items.size();
		if (!asked.isEmpty() && (!shippedOrDelivered || !oneLinePerBook)) {
			throw ShopErrors.refuse("returnNotAllowed");
		}
		List<ReturnPlan> plan = new ArrayList<>();
		int copies = 0;
		for (ShopReturns.ReturnLineInput line : asked) {
			OrderItem item = item(items, line);
			int left = item.qty() - back.getOrDefault(item.key(), 0);
			if (line.qty() > left) {
				throw ShopErrors.refuse("returnTooMany");
			}
			plan.add(new ReturnPlan(item, line.qty(), line.restock()));
			copies += line.qty();
		}
		if (copies == 0 && refund.signum() == 0) {
			throw ShopErrors.refuse("returnNothing");
		}
		BigDecimal unrefunded = facts.paid().subtract(facts.refunded());
		if (refund.signum() > 0 && refund.compareTo(unrefunded) > 0) {
			throw ShopErrors.refuse("refundTooHigh");
		}
		boolean copiesLeft = shippedOrDelivered && items.stream().anyMatch(item -> back.getOrDefault(item.key(), 0) < item.qty());
		// The payment flag is not read here: this check is about the return action only.
		List<String> allowed = ShopOrderRules.allowed(facts.status(), facts.deliveryKind(), facts.paymentKind(), facts.due(), facts.paid(),
				facts.total(), facts.refunded(), copiesLeft, false);
		if (!allowed.contains(ShopOrderRules.RETURN_REFUND)) {
			throw ShopErrors.refuse("returnNotAllowed");
		}
		String code = facts.code();
		List<ShopReturns.Line> lines = new ArrayList<>();
		for (ReturnPlan line : plan) {
			for (UUID bookId : booksOf(line.item())) {
				stockBack(bookId, line.qty(), line.restock(), orderId, code, actorId);
			}
			lines.add(new ShopReturns.Line(line.item().bookId(), line.item().setId(), null, line.item().title(), line.qty(), line.restock()));
		}
		if (copies > 0) {
			orders.event(orderId, "RETURN_ITEMS", null, summary(plan), actorId, now);
		}
		returns.insert(null, orderId, input.reason(), note, refund, refund.signum() > 0 ? input.refundMethod() : null, day, lines,
				actorId);
		Map<String, Integer> after = returns.returnedByOrderLine(orderId);
		if (copies > 0 && shippedOrDelivered && items.stream().allMatch(item -> after.getOrDefault(item.key(), 0) >= item.qty())) {
			orders.setStatus(orderId, RETURNED, now);
			orders.event(orderId, ShopOrderRules.RETURN, RETURNED, note == null ? input.reason() : input.reason() + ": " + note, actorId,
					now);
			if (!"COURIER_FAILED".equals(input.reason()) && !ShopOrderKinds.PICKUP.equals(facts.deliveryKind())) {
				blockAfterReturns(orderId, actorId, now);
			}
		}
		if (refund.signum() > 0) {
			jdbc.update("update shop_orders set refund_amount = coalesce(refund_amount, 0) + ?, refund_note = ?, updated_at = ? where id = ?",
					refund, note == null ? input.reason() : note, Timestamp.from(now), orderId);
			orders.event(orderId, ShopOrderRules.REFUND, null, "Refund " + refund + ": " + input.refundMethod(), actorId, now);
			notices.done(StaffTasks.bookRefund(orderId));
			notices.refundRecorded(orderId, refund, actorId);
		}
		audit.record("SHOP_ORDER_RETURNED", "SHOP_ORDER", orderId);
	}

	/** The order's code and total, under its lock, for a delete. */
	record Locked(String code, BigDecimal total) {
	}

	@Transactional
	Locked lockForDelete(UUID orderId) {
		Facts facts = facts(orderId).orElseThrow(ShopSupport::notFound);
		return new Locked(facts.code(), facts.total());
	}

	/**
	 * Removes the order row. Its lines, events, payments and returns go with it; stock moves and student notices keep their rows (their
	 * link empties). The order's open staff tasks are finished first.
	 */
	@Transactional
	void remove(UUID orderId) {
		notices.done(StaffTasks.bookOrder(orderId));
		notices.done(StaffTasks.bookRefund(orderId));
		jdbc.update("delete from shop_orders where id = ?", orderId);
		audit.record("SHOP_ORDER_DELETED", "SHOP_ORDER", orderId);
	}

	/**
	 * Marks every PAID online payment of the order as reversed (the money did not stay with the shop). The order's paid falls by their sum,
	 * its due rises by the same, and neither goes below zero. Nothing paid refuses {@code paymentNotPaid}.
	 */
	@Transactional
	void reversePayment(UUID orderId, String note, UUID actorId) {
		facts(orderId).orElseThrow(ShopSupport::notFound);
		Instant now = clock.instant();
		Timestamp stamp = Timestamp.from(now);
		BigDecimal reversed = jdbc.queryForObject(
				"select coalesce(sum(amount), 0) from shop_payments where order_id = ? and status = 'PAID'", BigDecimal.class, orderId);
		if (reversed == null || reversed.signum() <= 0) {
			throw ShopErrors.refuse("paymentNotPaid");
		}
		jdbc.update("""
				update shop_payments set status = 'REVERSED', reversed_at = ?, reversed_by = ?, reverse_note = ?, updated_at = ?
				where order_id = ? and status = 'PAID'
				""", stamp, actorId, note, stamp, orderId);
		jdbc.update("update shop_orders set paid = greatest(paid - ?, 0), due = greatest(due + ?, 0), updated_at = ? where id = ?",
				reversed, reversed, stamp, orderId);
		orders.event(orderId, "PAYMENT_REVERSED", null, note, actorId, now);
		audit.record("SHOP_ORDER_PAYMENT_REVERSED", "SHOP_ORDER", orderId);
	}

	/** One copy-count of a book: back on the shelf, or back and written off (a damaged move with no order link). */
	private void stockBack(UUID bookId, int qty, boolean restock, UUID orderId, String code, UUID actor) {
		stock.move(bookId, qty, "RETURN", orderId, code, actor);
		if (!restock) {
			stock.move(bookId, -qty, "DAMAGED", null, code + " returned damaged", actor);
		}
	}

	/** The books a line stands for: the book itself, or each book of a set. Books deleted from the catalogue are left out. */
	private List<UUID> booksOf(OrderItem item) {
		if (item.bookId() != null) {
			Integer live = jdbc.queryForObject("select count(*) from shop_books where id = ? and deleted_at is null", Integer.class,
					item.bookId());
			return live != null && live > 0 ? List.of(item.bookId()) : List.of();
		}
		return jdbc.queryForList("""
				select sb.book_id from shop_set_books sb join shop_books b on b.id = sb.book_id
				where sb.set_id = ? and b.deleted_at is null
				""", UUID.class, item.setId());
	}

	private List<OrderItem> orderItems(UUID orderId) {
		return jdbc.query("select book_id, set_id, title, qty from shop_order_items where order_id = ? order by title, id",
				(rs, i) -> new OrderItem(rs.getObject("book_id", UUID.class), rs.getObject("set_id", UUID.class), rs.getString("title"),
						rs.getInt("qty")),
				orderId);
	}

	private static OrderItem item(List<OrderItem> items, ShopReturns.ReturnLineInput line) {
		for (OrderItem item : items) {
			boolean same = line.bookId() != null ? line.bookId().equals(item.bookId())
					: line.setId() != null && line.setId().equals(item.setId());
			if (same) {
				return item;
			}
		}
		throw ShopSupport.validation("lines", "Choose a line of this order.");
	}

	/** The date as sent (yyyy-mm-dd); null when empty, which the head check then refuses. */
	private static LocalDate returnDate(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(text.trim());
		}
		catch (DateTimeParseException exception) {
			throw ShopSupport.validation("refundedOn", "Choose today or an earlier date.");
		}
	}

	private static String summary(List<ReturnPlan> plan) {
		return plan.stream()
			.map(line -> line.item().title() + " x" + line.qty() + (line.restock() ? "" : " (written off)"))
			.collect(Collectors.joining(", "));
	}

	private void note(UUID id, ShopOrderAction input, UUID actor, Instant now) {
		String note = ShopSupport.text(input.note(), "note", 1000, true);
		orders.event(id, ShopOrderRules.NOTE, null, note, actor, now);
	}

	private void address(UUID id, Facts facts, ShopOrderAction input, UUID actor, Instant now) {
		if (!ShopOrderRules.ADDRESS_OPEN.contains(facts.status()) || facts.pickup()) {
			throw ShopErrors.refuse("statusStep");
		}
		ShopAddress address = input.address();
		if (address == null) {
			throw ShopSupport.validation("address", "This is required.");
		}
		String phone = ShopSupport.text(address.phone(), "phone", 32, true);
		jdbc.update("""
				update shop_orders set recipient_name = ?, phone = ?, district = ?, area = ?, address_line = ?, updated_at = ?
				where id = ?
				""", ShopSupport.text(address.recipientName(), "recipientName", 200, true), PhoneNumbers.normalize(phone),
				ShopSupport.text(address.district(), "district", 100, true), ShopSupport.text(address.area(), "area", 200, true),
				ShopSupport.text(address.addressLine(), "addressLine", 500, true), Timestamp.from(now), id);
		orders.event(id, ShopOrderRules.ADDRESS, null, "Address changed", actor, now);
	}

	private void receiveCash(UUID id, BigDecimal due, UUID actor, Instant now) {
		jdbc.update("""
				update shop_orders set paid = paid + ?, due = 0, cash_received_at = ?, cash_received_by = ?, updated_at = ? where id = ?
				""", due, Timestamp.from(now), actor, Timestamp.from(now), id);
	}

	private void setCourier(UUID id, UUID courier, String tracking, Instant now) {
		jdbc.update("update shop_orders set courier_id = ?, tracking_code = coalesce(?, tracking_code), updated_at = ? where id = ?",
				courier, tracking, Timestamp.from(now), id);
	}

	private void requireActiveCourier(UUID courier) {
		Optional<Boolean> active = jdbc.query("select active from shop_couriers where id = ? and deleted_at is null",
				(rs, i) -> rs.getBoolean(1), courier).stream().findFirst();
		if (active.isEmpty() || !active.get()) {
			throw ShopErrors.refuse("courierRequired");
		}
	}

	private static void requireStatus(Facts facts, String status) {
		if (!status.equals(facts.status())) {
			throw ShopErrors.refuse("statusStep");
		}
	}

	private Optional<Facts> facts(UUID orderId) {
		return jdbc.query("""
				select status, delivery_kind, payment_kind, paid, due, phone_confirmed, courier_id, cash_received_at is not null as cashed, total,
				    coalesce(refund_amount, 0) as refunded, order_code
				from shop_orders where id = ? for update
				""", (rs, i) -> new Facts(rs.getString("status"), rs.getString("delivery_kind"), rs.getString("payment_kind"),
				rs.getBigDecimal("paid"), rs.getBigDecimal("due"), rs.getBoolean("phone_confirmed"),
				rs.getObject("courier_id", UUID.class), rs.getBoolean("cashed"), rs.getBigDecimal("total"), rs.getBigDecimal("refunded"),
				rs.getString("order_code")), orderId).stream().findFirst();
	}

}
