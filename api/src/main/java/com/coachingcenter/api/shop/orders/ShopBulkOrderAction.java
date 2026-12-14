package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

/** Pack or ship many orders at once. A ship sets the courier and the status; tracking codes are typed on each order (contracts 3.5). */
public record ShopBulkOrderAction(List<UUID> ids, String action, UUID courierId) {
}
