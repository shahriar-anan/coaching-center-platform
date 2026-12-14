package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/** Which staff steps a status allows (contracts 3.5 and PLAN section 4). Permissions are checked on top of this by the caller. */
final class ShopOrderRules {

	static final String CONFIRM = "CONFIRM";

	static final String PHONE_CONFIRMED = "PHONE_CONFIRMED";

	static final String PACK = "PACK";

	static final String SHIP = "SHIP";

	static final String DELIVER = "DELIVER";

	static final String READY_FOR_PICKUP = "READY_FOR_PICKUP";

	static final String COLLECT = "COLLECT";

	static final String CASH_RECEIVED = "CASH_RECEIVED";

	static final String CANCEL = "CANCEL";

	static final String REFUND = "REFUND";

	static final String RETURN = "RETURN";

	static final String NOTE = "NOTE";

	static final String ADDRESS = "ADDRESS";

	/** The kinds that move money, and so need the Master Admin ({@code SHOP_MONEY}). */
	static final List<String> MONEY = List.of(CANCEL, REFUND, CASH_RECEIVED);

	/** Every kind a staff request may name. */
	static final List<String> ALL = List.of(CONFIRM, PHONE_CONFIRMED, PACK, "SHIP", DELIVER, READY_FOR_PICKUP, COLLECT, CASH_RECEIVED,
			CANCEL, REFUND, RETURN, NOTE, ADDRESS);

	/** The statuses an order may be cancelled from: any before it is shipped. */
	static final List<String> CANCELLABLE = List.of("AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP");

	/** The statuses whose address may still change: before it is shipped, and only for delivery. */
	static final List<String> ADDRESS_OPEN = List.of("AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED");

	private ShopOrderRules() {
	}

	/** The kinds allowed on an order now, before the permission check. */
	static List<String> allowed(String status, String deliveryKind, String paymentKind, BigDecimal due, BigDecimal paid,
			BigDecimal total) {
		boolean pickup = ShopOrderKinds.PICKUP.equals(deliveryKind);
		boolean money = paid != null && paid.signum() > 0;
		List<String> out = new ArrayList<>();
		switch (status) {
			case "AWAITING_PAYMENT" -> {
				out.add(CANCEL);
				addressIf(out, pickup);
			}
			case "PLACED" -> {
				out.add(CONFIRM);
				out.add(PHONE_CONFIRMED);
				out.add(CANCEL);
				addressIf(out, pickup);
			}
			case "CONFIRMED" -> {
				out.add(pickup ? READY_FOR_PICKUP : PACK);
				out.add(CANCEL);
				addressIf(out, pickup);
			}
			case "PACKED" -> {
				if (!pickup) {
					out.add(SHIP);
				}
				out.add(CANCEL);
				addressIf(out, pickup);
			}
			case "SHIPPED" -> {
				out.add(DELIVER);
				out.add(SHIP);
				out.add(RETURN);
			}
			case "DELIVERED" -> {
				if (ShopOrderKinds.COD.equals(paymentKind) && due != null && due.signum() > 0) {
					out.add(CASH_RECEIVED);
				}
				out.add(RETURN);
			}
			case "READY_FOR_PICKUP" -> {
				out.add(COLLECT);
				out.add(CANCEL);
			}
			case "CANCELLED", "RETURNED", "EXPIRED" -> {
				if (money) {
					out.add(REFUND);
				}
			}
			default -> {
			}
		}
		// Paid more than the order costs (a second payment): the extra can be recorded as refunded in any status.
		if (money && total != null && paid.compareTo(total) > 0 && !out.contains(REFUND)) {
			out.add(REFUND);
		}
		out.add(NOTE);
		return out;
	}

	private static void addressIf(List<String> out, boolean pickup) {
		if (!pickup) {
			out.add(ADDRESS);
		}
	}

}
