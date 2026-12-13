package com.coachingcenter.api.shop.orders;

import java.util.List;

/** A page of customers. */
public record ShopCustomerPage(List<ShopCustomerRow> items, long total, int page, boolean hasMore) {
}
