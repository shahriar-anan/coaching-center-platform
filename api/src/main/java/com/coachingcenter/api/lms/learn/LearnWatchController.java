package com.coachingcenter.api.lms.learn;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/** The staff watch report of a course (contracts section 3, "Public and student", staff row). LMS_READ, and an Instructor's own courses. */
@RestController
public class LearnWatchController {

	private final LearnWatchService watch;

	private final PermissionChecker permissions;

	public LearnWatchController(LearnWatchService watch, PermissionChecker permissions) {
		this.watch = watch;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}/watch")
	public List<LearnViews.WatchRow> watch(@PathVariable UUID id) {
		CurrentActor actor = LearnViewer.actor();
		if (actor == null) {
			throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
		}
		if (!permissions.has(Permissions.LMS_READ)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
		return watch.report(id, actor);
	}

}
