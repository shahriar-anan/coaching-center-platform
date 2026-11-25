package com.coachingcenter.api.lms.learn;

import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * Who is reading a course page. Only a STUDENT is "signed in" for the course rules: a staff token reads the public pages as a visitor,
 * and the student routes refuse it (contracts section 1).
 */
public final class LearnViewer {

	private LearnViewer() {
	}

	/** The signed-in student's id, or empty for a visitor (no token, or a staff token). */
	public static Optional<UUID> studentId() {
		CurrentActor actor = actor();
		return actor != null && actor.role() == Role.STUDENT ? Optional.of(actor.userId()) : Optional.empty();
	}

	/** The signed-in student's id; 401 with no token, 403 for a staff token. */
	public static UUID requireStudent() {
		CurrentActor actor = actor();
		if (actor == null) {
			throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
		}
		if (actor.role() != Role.STUDENT) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
		return actor.userId();
	}

	/** The signed-in actor (any role), or null. */
	public static CurrentActor actor() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		return null;
	}

}
