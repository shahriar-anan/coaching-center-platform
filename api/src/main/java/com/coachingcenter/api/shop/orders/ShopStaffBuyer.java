package com.coachingcenter.api.shop.orders;

import java.util.UUID;

/** The buyer of an order, with the counts the staff look at (contracts section 4, StaffOrder.buyer). */
public record ShopStaffBuyer(UUID userId, String name, long orders, long delivered, long returned, long cancelled, boolean codBlocked) {
}
