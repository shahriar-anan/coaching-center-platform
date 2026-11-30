package com.coachingcenter.api.lms;

import org.springframework.stereotype.Component;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.PermissionContributor;
import com.coachingcenter.api.auth.permission.PermissionRegistry;
import com.coachingcenter.api.auth.permission.PermissionScope;
import com.coachingcenter.api.auth.permission.Permissions;

/**
 * Who may do what with online courses (contracts section 4). An Instructor's read and answer rights are limited to their own courses,
 * which the service checks; the grant here only lets them into the screens. Students get no course permission: they reach their own
 * enrolments by ownership in the service.
 */
@Component
public class LmsPermissionContributor implements PermissionContributor {

	@Override
	public void contribute(PermissionRegistry registry) {
		for (Role role : new Role[] { Role.MASTER_ADMIN, Role.SYSTEM_ADMIN, Role.INSTRUCTOR }) {
			registry.grant(role, Permissions.LMS_READ, PermissionScope.ANY);
		}
		for (Role role : new Role[] { Role.MASTER_ADMIN, Role.SYSTEM_ADMIN }) {
			registry.grant(role, Permissions.LMS_EDIT, PermissionScope.ANY);
			registry.grant(role, Permissions.LMS_PAYMENT_RECORD, PermissionScope.ANY);
			registry.grant(role, Permissions.LMS_QA_MODERATE, PermissionScope.ANY);
		}
		for (Role role : new Role[] { Role.MASTER_ADMIN, Role.SYSTEM_ADMIN, Role.INSTRUCTOR }) {
			registry.grant(role, Permissions.LMS_QA_ANSWER, PermissionScope.ANY);
		}
		registry.grant(Role.MASTER_ADMIN, Permissions.LMS_PUBLISH, PermissionScope.ANY);
		registry.grant(Role.MASTER_ADMIN, Permissions.LMS_GRANT, PermissionScope.ANY);
		registry.grant(Role.MASTER_ADMIN, Permissions.LMS_PAYMENT_VOID, PermissionScope.ANY);
		registry.grant(Role.MASTER_ADMIN, Permissions.LMS_REFUND, PermissionScope.ANY);
	}

}
