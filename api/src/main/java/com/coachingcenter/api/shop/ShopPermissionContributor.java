package com.coachingcenter.api.shop;

import org.springframework.stereotype.Component;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.PermissionContributor;
import com.coachingcenter.api.auth.permission.PermissionRegistry;
import com.coachingcenter.api.auth.permission.PermissionScope;
import com.coachingcenter.api.auth.permission.Permissions;

/**
 * Who may do what in the bookstore. The Master Admin and System Admin do everything (edit, publish, prices and money, orders); only
 * the Master Admin deletes. Instructors and students get nothing here: a student's own orders are checked by ownership.
 */
@Component
public class ShopPermissionContributor implements PermissionContributor {

	@Override
	public void contribute(PermissionRegistry registry) {
		for (Role role : new Role[] { Role.MASTER_ADMIN, Role.SYSTEM_ADMIN }) {
			registry.grant(role, Permissions.SHOP_VIEW, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_EDIT, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_ORDERS, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_PUBLISH, PermissionScope.ANY);
			registry.grant(role, Permissions.SHOP_MONEY, PermissionScope.ANY);
		}
		registry.grant(Role.MASTER_ADMIN, Permissions.SHOP_DELETE, PermissionScope.ANY);
	}

}
