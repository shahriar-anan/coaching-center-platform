package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.List;

/** The checkout form: the address, the cart, the two kinds, and the total the buyer saw (contracts section 4, CheckoutRequest). */
public record ShopCheckoutRequest(String recipientName, String phone, String district, String area, String addressLine,
		List<ShopCartItem> items, String deliveryKind, String paymentKind, String note, BigDecimal expectedTotal) {

	public ShopAddress address() {
		return new ShopAddress(recipientName, phone, district, area, addressLine);
	}

}
