package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.Map;

/** A page of the staff order list, with the count of every status for the other filters (for the tabs). */
public record ShopStaffOrderPage(List<ShopStaffOrderRow> items, long total, int page, boolean hasMore, Map<String, Long> counts) {
}
