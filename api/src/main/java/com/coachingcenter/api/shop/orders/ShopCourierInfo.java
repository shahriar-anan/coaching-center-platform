package com.coachingcenter.api.shop.orders;

/** The courier of an order. {@code trackingUrl} is the courier's link with the code filled in, or null without a code. */
public record ShopCourierInfo(String name, String trackingCode, String trackingUrl) {
}
