package com.coachingcenter.api.shop;

import java.util.UUID;

import org.springframework.stereotype.Component;

/** Used until the back-in-stock alerts replace it with {@code @Primary}. It does nothing. */
@Component
public class ShopRestockDefault implements ShopRestock {

	@Override
	public void bookAvailable(UUID bookId) {
		// Nobody is waiting yet.
	}

}
