package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.UUID;

/**
 * One line of an order that copies can still come back from (contracts 3.6). {@code sold} is the line's count, {@code returned} the
 * copies already back, {@code unitPrice} the line total divided by the count. Empty unless the order is shipped or delivered.
 */
public record Returnable(UUID bookId, UUID setId, String title, int sold, int returned, BigDecimal unitPrice) {
}
