package com.coachingcenter.api.shop.orders;

/** The note for marking an online payment as reversed (contracts 3.6): required, at most 500 characters. */
public record ShopReversePayment(String note) {
}
