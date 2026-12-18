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

	private final ShopNotices notices;

	public ShopSettingsController(ShopSettings settings, ShopAccess access, ShopNotices notices) {
		this.settings = settings;
		this.access = access;
		this.notices = notices;
	}

	@GetMapping("/api/v1/staff/shop/settings")
	public ShopSettings.Values get() {
		access.require(Permissions.SHOP_VIEW);
		return settings.get();
	}

	@PutMapping("/api/v1/staff/shop/settings")
	public ShopSettings.Values put(@RequestBody ShopSettings.Values input) {
		access.require(Permissions.SHOP_MONEY);
		ShopSettings.Values saved = settings.put(input, ShopSupport.actorId());
		notices.shopSettings("SETTINGS", ShopSupport.actorId());
		return saved;
	}

}
