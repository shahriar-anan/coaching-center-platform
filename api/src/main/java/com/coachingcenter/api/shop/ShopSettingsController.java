package com.coachingcenter.api.shop;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.Permissions;

/** The bookstore settings page (contracts section 3.7). */
@RestController
public class ShopSettingsController {

	private final ShopSettings settings;

	private final ShopAccess access;

	public ShopSettingsController(ShopSettings settings, ShopAccess access) {
		this.settings = settings;
		this.access = access;
	}

	@GetMapping("/api/v1/staff/shop/settings")
	public ShopSettings.Values get() {
		access.require(Permissions.SHOP_VIEW);
		return settings.get();
	}

	@PutMapping("/api/v1/staff/shop/settings")
	public ShopSettings.Values put(@RequestBody ShopSettings.Values input) {
		access.require(Permissions.SHOP_MONEY);
		return settings.put(input, ShopSupport.actorId());
	}

}
