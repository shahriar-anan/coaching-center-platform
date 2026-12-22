package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.List;

import com.coachingcenter.api.shop.ShopDeletes;

/**
 * What a delete of an online order would take (contracts 3.6): its code, the copies still out, and the money paid online and not refunded
 * (null when nothing is owed back).
 */
public record ShopOrderDeletePreview(String code, List<ShopDeletes.CopiesOut> copies, BigDecimal paidUnrefunded) {
}
