package com.coachingcenter.api.shop.orders;

import java.time.Instant;
import java.util.UUID;

/** A block on cash on delivery, by account or by phone (contracts 3.5). */
public record ShopCodBlock(UUID id, UUID userId, String userName, String phone, String reason, Instant at, String byName) {
}
