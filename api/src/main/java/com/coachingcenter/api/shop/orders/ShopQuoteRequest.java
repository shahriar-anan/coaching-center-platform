package com.coachingcenter.api.shop.orders;

import java.util.List;

/** The cart as the browser holds it, and the delivery option the buyer picked (null before the choice). */
public record ShopQuoteRequest(List<ShopCartItem> items, String deliveryKind) {
}
