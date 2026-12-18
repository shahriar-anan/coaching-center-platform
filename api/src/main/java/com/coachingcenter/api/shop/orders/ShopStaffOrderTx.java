package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.PhoneNumbers;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSettings;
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

	ShopStaffOrderTx(JdbcTemplate jdbc, ShopOrderTx orders, ShopNotices notices, AuditRecorder audit, Clock clock, ShopSettings settings) {
		this.jdbc = jdbc;
		this.orders = orders;
		this.notices = notices;
		this.audit = audit;
		this.clock = clock;
		this.settings = settings;
	}

	/** The order's facts the steps read, under its lock. */
	private record Facts(String status, String deliveryKind, String paymentKind, BigDecimal paid, BigDecimal due, boolean phoneConfirmed,
			UUID courierId, boolean cashed, BigDecimal total) {

		boolean pickup() {
			return ShopOrderKinds.PICKUP.equals(deliveryKind);
		}

		boolean cod() {
			return ShopOrderKinds.COD.equals(paymentKind);
		}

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
				select status, delivery_kind, payment_kind, paid, due, phone_confirmed, courier_id, cash_received_at is not null as cashed, total
				from shop_orders where id = ? for update
				""", (rs, i) -> new Facts(rs.getString("status"), rs.getString("delivery_kind"), rs.getString("payment_kind"),
				rs.getBigDecimal("paid"), rs.getBigDecimal("due"), rs.getBoolean("phone_confirmed"),
				rs.getObject("courier_id", UUID.class), rs.getBoolean("cashed"), rs.getBigDecimal("total")), orderId).stream().findFirst();
	}

}
