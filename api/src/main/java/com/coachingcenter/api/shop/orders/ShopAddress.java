package com.coachingcenter.api.shop.orders;

/** A delivery address as the buyer typed it, the phone already normalised (contracts section 4, Address). */
public record ShopAddress(String recipientName, String phone, String district, String area, String addressLine) {
}
