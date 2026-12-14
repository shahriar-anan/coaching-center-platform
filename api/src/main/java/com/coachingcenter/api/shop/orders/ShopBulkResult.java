package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

/** How many orders a bulk step changed, and the ones it refused with their reason keys. */
public record ShopBulkResult(int changed, List<Refused> refused) {

	public record Refused(UUID id, String key) {
	}

}
