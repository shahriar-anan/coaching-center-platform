package com.coachingcenter.api.shop.orders;

import java.util.UUID;

/** An order made, and the SSLCommerz page to pay on (null when nothing is paid online now). */
public record ShopOrderStarted(UUID orderId, String orderNo, String redirectUrl) {
}
