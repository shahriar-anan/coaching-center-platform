package com.coachingcenter.api.shop;

import java.util.UUID;

/**
 * Told when a book becomes buyable again (its count rose from zero, it was marked in stock, or it was published while in stock).
 * The real implementation is marked {@code @Primary} and tells everyone waiting.
 */
public interface ShopRestock {

	void bookAvailable(UUID bookId);

}
