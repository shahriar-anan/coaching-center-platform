package com.coachingcenter.api.shop.orders;

/** The delivery, payment and status words of a bookstore order (contracts section 4). */
public final class ShopOrderKinds {

	public static final String INSIDE = "INSIDE";

	public static final String OUTSIDE = "OUTSIDE";

	public static final String PICKUP = "PICKUP";

	public static final String ONLINE = "ONLINE";

	public static final String COD = "COD";

	/** The payment kind of a pickup order: paid at the centre. */
	public static final String PAY_AT_PICKUP = "PICKUP";

	public static final String FULL = "FULL";

	public static final String DELIVERY_FEE = "DELIVERY_FEE";

	public static final String AWAITING_PAYMENT = "AWAITING_PAYMENT";

	public static final String PLACED = "PLACED";

	public static final String CONFIRMED = "CONFIRMED";

	public static final String PACKED = "PACKED";

	public static final String SHIPPED = "SHIPPED";

	public static final String DELIVERED = "DELIVERED";

	public static final String READY_FOR_PICKUP = "READY_FOR_PICKUP";

	public static final String COLLECTED = "COLLECTED";

	public static final String CANCELLED = "CANCELLED";

	public static final String RETURNED = "RETURNED";

	public static final String EXPIRED = "EXPIRED";

	private ShopOrderKinds() {
	}

}
