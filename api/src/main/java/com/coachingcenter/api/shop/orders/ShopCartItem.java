package com.coachingcenter.api.shop.orders;

import java.util.UUID;

/** One cart line: exactly one of {@code bookId} and {@code setId}, and a quantity from 1 to 20 (contracts section 4). */
public record ShopCartItem(UUID bookId, UUID setId, int qty) {
}
