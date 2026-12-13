package com.coachingcenter.api.shop.orders;

import java.util.UUID;

/** The body of a COD block: an account, a phone, or both; the reason is required. */
public record ShopCodBlockInput(UUID userId, String phone, String reason) {
}
