package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.require;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.lms.staff.LmsInstructorService.AccountView;
import com.coachingcenter.api.lms.staff.LmsInstructorService.InstructorInput;
import com.coachingcenter.api.lms.staff.LmsInstructorService.InstructorView;

/** Instructor profiles and the staff accounts they can link to (contracts section 3). */
@RestController
public class LmsInstructorController {

	private final LmsInstructorService instructors;

	private final PermissionChecker permissions;

	public LmsInstructorController(LmsInstructorService instructors, PermissionChecker permissions) {
		this.instructors = instructors;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/instructors")
	public List<InstructorView> list() {
		require(permissions, Permissions.LMS_READ);
		return instructors.list();
	}

	@PostMapping("/api/v1/staff/lms/instructors")
	@ResponseStatus(HttpStatus.CREATED)
	public InstructorView create(@RequestBody InstructorInput body) {
		require(permissions, Permissions.LMS_EDIT);
		return instructors.create(body);
	}

	@PutMapping("/api/v1/staff/lms/instructors/{id}")
	public InstructorView update(@PathVariable UUID id, @RequestBody InstructorInput body) {
		require(permissions, Permissions.LMS_EDIT);
		return instructors.update(id, body);
	}

	@GetMapping("/api/v1/staff/lms/instructor-accounts")
	public List<AccountView> accounts() {
		require(permissions, Permissions.LMS_EDIT);
		return instructors.accounts();
	}

}
