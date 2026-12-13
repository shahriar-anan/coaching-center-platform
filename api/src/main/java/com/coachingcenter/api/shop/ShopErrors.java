package com.coachingcenter.api.shop;

import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * A bookstore rule refused an action: 409 {@code SHOP_REFUSED} with the message {@code shopErrors.<key>}, which the web translates.
 * A new key needs its text in the web's {@code shopErrors.ts} (contracts section 2).
 */
public final class ShopErrors {

	private static final String PREFIX = "shopErrors.";

	private ShopErrors() {
	}

	public static ApiException refuse(String key) {
		return new ApiException(ErrorCode.SHOP_REFUSED, HttpStatus.CONFLICT, PREFIX + key);
	}

}
