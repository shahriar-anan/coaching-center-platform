package com.coachingcenter.api.shop;

import org.springframework.stereotype.Component;

import com.coachingcenter.api.auth.permission.PermissionChecker;

/** The permission checks of the bookstore (contracts section 5). Grants are in {@link ShopPermissionContributor}. */
@Component
public class ShopAccess {

	private final PermissionChecker permissions;

	public ShopAccess(PermissionChecker permissions) {
		this.permissions = permissions;
	}

	public boolean has(String permission) {
		return permissions.has(permission);
	}

	/** Throws 403 {@code ACCESS_DENIED} when the caller lacks the permission. */
	public void require(String permission) {
		if (!permissions.has(permission)) {
			throw ShopSupport.denied();
		}
	}

}
