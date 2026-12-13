package com.coachingcenter.api.shop.orders;

import java.util.UUID;

/** A courier for the bookstore (contracts section 2 and 3.5). {@code trackingUrl} may hold {@code {code}} where the tracking code goes. */
public record ShopCourier(UUID id, String name, String trackingUrl, boolean active, int position) {
}
