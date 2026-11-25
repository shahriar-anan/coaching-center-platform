package com.coachingcenter.api.lms.staff;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;

/**
 * What the staff course controllers and services share: the signed-in user, the refusal for a missing permission (403, as the other
 * routes), and the common field errors. The same rules as the offline package's helper, which is package-private there.
 */
final class LmsStaffSupport {

	/** The largest title, in characters, that a category or instructor name may hold (the column is VARCHAR(200)). */
	static final int MAX_NAME_LENGTH = 200;

	private LmsStaffSupport() {
	}

	static UUID actorId() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor.userId();
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	static Role actorRole() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor.role();
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	static void require(PermissionChecker permissions, String permission) {
		if (!permissions.has(permission)) {
			throw denied();
		}
	}

	static ApiException denied() {
		return new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
	}

	static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	static ApiException validation(String field, String message) {
		return validation(List.of(new FieldErrorDetail(field, message)));
	}

	static ApiException validation(List<FieldErrorDetail> problems) {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.", problems);
	}

	static ApiException tooLarge() {
		return new ApiException(ErrorCode.FILE_TOO_LARGE, HttpStatus.PAYLOAD_TOO_LARGE, "File is too large.");
	}

	/** A trimmed name, or null when blank. A name longer than the column is a field error. */
	static String name(String value, String field) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String trimmed = value.trim();
		if (trimmed.length() > MAX_NAME_LENGTH) {
			throw validation(field, "Use at most " + MAX_NAME_LENGTH + " characters.");
		}
		return trimmed;
	}

}
