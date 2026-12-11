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
import com.coachingcenter.api.lms.staff.LmsCategoryService.CategoryInput;
import com.coachingcenter.api.lms.staff.LmsCategoryService.CategoryOrder;
import com.coachingcenter.api.lms.staff.LmsCategoryService.CategoryView;

import tools.jackson.databind.JsonNode;

/** Course categories for the staff screens (contracts section 3). Reading needs LMS_READ; every change needs LMS_EDIT. */
@RestController
public class LmsCategoryController {

	private final LmsCategoryService categories;

	private final PermissionChecker permissions;

	public LmsCategoryController(LmsCategoryService categories, PermissionChecker permissions) {
		this.categories = categories;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/categories")
	public List<CategoryView> list() {
		require(permissions, Permissions.LMS_READ);
		return categories.list();
	}

	@GetMapping("/api/v1/staff/lms/categories/{id}")
	public CategoryView get(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_READ);
		return categories.get(id);
	}

	@PostMapping("/api/v1/staff/lms/categories")
	@ResponseStatus(HttpStatus.CREATED)
	public CategoryView create(@RequestBody CategoryInput body) {
		require(permissions, Permissions.LMS_EDIT);
		return categories.create(body);
	}

	/** The body may leave out {@code parentId}: then the category keeps its parent. Sent as null, it moves to the top. */
	@PutMapping("/api/v1/staff/lms/categories/{id}")
	public CategoryView update(@PathVariable UUID id, @RequestBody JsonNode body) {
		require(permissions, Permissions.LMS_EDIT);
		return categories.update(id, input(body), body.has("parentId"));
	}

	@PostMapping("/api/v1/staff/lms/categories/order")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void order(@RequestBody CategoryOrder body) {
		require(permissions, Permissions.LMS_EDIT);
		categories.reorder(body.parentId(), body.ids());
	}

	/** Deleting is the Master Admin's alone (LMS_PUBLISH), as deleting a course is; the System Admin may create, rename and move. */
	@DeleteMapping("/api/v1/staff/lms/categories/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		categories.delete(id);
	}

	private static CategoryInput input(JsonNode body) {
		return new CategoryInput(text(body, "titleEn"), text(body, "titleBn"), parent(body));
	}

	private static String text(JsonNode body, String field) {
		return body.has(field) && !body.get(field).isNull() ? body.get(field).asText() : null;
	}

	private static UUID parent(JsonNode body) {
		String value = text(body, "parentId");
		if (value == null) {
			return null;
		}
		try {
			return UUID.fromString(value);
		}
		catch (IllegalArgumentException e) {
			throw LmsStaffSupport.validation("parentId", "Choose a category.");
		}
	}

}
