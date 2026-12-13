package com.coachingcenter.api.shop;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * The bookstore switch ({@code app.shop.enabled}, env {@code SHOP_ENABLED}). Off by default: while it is off every bookstore route
 * answers 404 ({@link ShopSwitchFilter}) (contracts section 1).
 */
@Component
public class ShopSwitch {

	private final boolean enabled;

	public ShopSwitch(@Value("${app.shop.enabled:false}") boolean enabled) {
		this.enabled = enabled;
	}

	public boolean isEnabled() {
		return enabled;
	}

}
