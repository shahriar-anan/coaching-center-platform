package com.coachingcenter.api.shop.orders;

/** The body of a courier create or update. A missing {@code active} means active; a missing {@code position} means 0. */
public record ShopCourierInput(String name, String trackingUrl, Boolean active, Integer position) {
}
