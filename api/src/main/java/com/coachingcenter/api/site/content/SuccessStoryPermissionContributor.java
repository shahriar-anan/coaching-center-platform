package com.coachingcenter.api.site.content;

import org.springframework.stereotype.Component;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.PermissionContributor;
import com.coachingcenter.api.auth.permission.PermissionRegistry;
import com.coachingcenter.api.auth.permission.PermissionScope;
import com.coachingcenter.api.auth.permission.Permissions;

/** Success stories: System Admins and the Master Admin write, publish, hide and order them; only the Master Admin deletes. */
@Component
public class SuccessStoryPermissionContributor implements PermissionContributor {

	@Override
	public void contribute(PermissionRegistry registry) {
		registry.grant(Role.MASTER_ADMIN, Permissions.SUCCESS_STORY_EDIT, PermissionScope.ANY);
		registry.grant(Role.SYSTEM_ADMIN, Permissions.SUCCESS_STORY_EDIT, PermissionScope.ANY);
		registry.grant(Role.MASTER_ADMIN, Permissions.SUCCESS_STORY_DELETE, PermissionScope.ANY);
	}

}
