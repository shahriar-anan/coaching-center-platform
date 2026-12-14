package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.require;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.lms.staff.LmsPackageService.PackageCourse;
import com.coachingcenter.api.lms.staff.LmsPackageService.PackageInput;
import com.coachingcenter.api.lms.staff.LmsPackageService.PackageView;

/**
 * Course packages for the staff screens. Reading needs LMS_READ; creating, saving, publishing and unpublishing need LMS_EDIT (the
 * Master Admin and the System Admin); deleting is the Master Admin's alone (LMS_PUBLISH), as deleting a course is.
 */
@RestController
public class LmsPackageController {

	private final LmsPackageService packages;

	private final PermissionChecker permissions;

	public LmsPackageController(LmsPackageService packages, PermissionChecker permissions) {
		this.packages = packages;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/packages")
	public List<PackageView> list() {
		require(permissions, Permissions.LMS_READ);
		return packages.list();
	}

	@GetMapping("/api/v1/staff/lms/packages/course-options")
	public List<PackageCourse> courseOptions() {
		require(permissions, Permissions.LMS_EDIT);
		return packages.courseOptions();
	}

	@GetMapping("/api/v1/staff/lms/packages/{id}")
	public PackageView get(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_READ);
		return packages.get(id);
	}

	@PostMapping("/api/v1/staff/lms/packages")
	@ResponseStatus(HttpStatus.CREATED)
	public PackageView create(@RequestBody PackageInput body) {
		require(permissions, Permissions.LMS_EDIT);
		return packages.create(body);
	}

	@PutMapping("/api/v1/staff/lms/packages/{id}")
	public PackageView update(@PathVariable UUID id, @RequestBody PackageInput body) {
		require(permissions, Permissions.LMS_EDIT);
		return packages.update(id, body);
	}

	@PostMapping("/api/v1/staff/lms/packages/{id}/publish")
	public PackageView publish(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_EDIT);
		return packages.publish(id);
	}

	@PostMapping("/api/v1/staff/lms/packages/{id}/unpublish")
	public PackageView unpublish(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_EDIT);
		return packages.unpublish(id);
	}

	@PostMapping("/api/v1/staff/lms/packages/order")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void order(@RequestBody PackageOrder body) {
		require(permissions, Permissions.LMS_EDIT);
		packages.reorder(body == null ? null : body.ids());
	}

	@DeleteMapping("/api/v1/staff/lms/packages/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		packages.delete(id);
	}

	/** The package ids in their new order. */
	public record PackageOrder(List<UUID> ids) {
	}

}
