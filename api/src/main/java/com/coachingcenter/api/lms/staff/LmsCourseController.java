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
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.staff.LmsCourseService.CourseRow;
import com.coachingcenter.api.lms.staff.LmsCourseService.CreateCourse;
import com.coachingcenter.api.lms.staff.LmsCourseService.CreatedCourse;
import com.coachingcenter.api.lms.staff.LmsCourseService.StaffCourseView;

/**
 * Staff course routes (contracts section 3, "Staff authoring"). Reading needs LMS_READ (an Instructor sees their own courses, checked in
 * the service). Drafts, discards and new courses need LMS_EDIT. Publishing, archiving, restoring and deleting need LMS_PUBLISH.
 */
@RestController
public class LmsCourseController {

	private final LmsCourseService courses;

	private final PermissionChecker permissions;

	public LmsCourseController(LmsCourseService courses, PermissionChecker permissions) {
		this.courses = courses;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/courses")
	public List<CourseRow> list() {
		require(permissions, Permissions.LMS_READ);
		return courses.list();
	}

	@PostMapping("/api/v1/staff/lms/courses")
	@ResponseStatus(HttpStatus.CREATED)
	public CreatedCourse create(@RequestBody CreateCourse body) {
		require(permissions, Permissions.LMS_EDIT);
		return courses.create(body);
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}")
	public StaffCourseView read(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_READ);
		return courses.read(id);
	}

	@PutMapping("/api/v1/staff/lms/courses/{id}/draft")
	public StaffCourseView saveDraft(@PathVariable UUID id, @RequestBody LmsCourseDraft body) {
		require(permissions, Permissions.LMS_EDIT);
		return courses.saveDraft(id, body);
	}

	@PostMapping("/api/v1/staff/lms/courses/{id}/discard")
	public StaffCourseView discard(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_EDIT);
		return courses.discard(id);
	}

	@PostMapping("/api/v1/staff/lms/courses/{id}/publish")
	public StaffCourseView publish(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		return courses.publish(id);
	}

	@PostMapping("/api/v1/staff/lms/courses/{id}/archive")
	public StaffCourseView archive(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		return courses.archive(id);
	}

	@PostMapping("/api/v1/staff/lms/courses/{id}/restore")
	public StaffCourseView restore(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		return courses.restore(id);
	}

	@DeleteMapping("/api/v1/staff/lms/courses/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		require(permissions, Permissions.LMS_PUBLISH);
		courses.delete(id);
	}

}
