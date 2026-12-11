package com.coachingcenter.api.site.content;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;

/**
 * What the blog and materials code share: the signed-in user, the refusals, text checks and the hash used to rate-limit likes.
 * The pages are managed under the notice board's permissions: System Admins and the Master Admin edit drafts, only the Master
 * Admin publishes, hides, pins and deletes (blog and materials plan, 12 Dec).
 */
final class ContentSupport {

	private ContentSupport() {
	}

	/** The signed-in user's id, or a 401. */
	static UUID actorId() {
		CurrentActor actor = actor();
		if (actor == null) {
			throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
		}
		return actor.userId();
	}

	/** The signed-in actor, or null for a visitor. */
	static CurrentActor actor() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		return null;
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
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.",
				List.of(new FieldErrorDetail(field, message)));
	}

	static ApiException tooLarge() {
		return new ApiException(ErrorCode.FILE_TOO_LARGE, HttpStatus.PAYLOAD_TOO_LARGE, "File is too large.");
	}

	/** A trimmed text, or null when blank. Longer than {@code max} is a field error; a blank required text is one too. */
	static String text(String value, String field, int max, boolean required) {
		String trimmed = value == null ? "" : value.trim();
		if (trimmed.isEmpty()) {
			if (required) {
				throw validation(field, "This is required.");
			}
			return null;
		}
		if (trimmed.length() > max) {
			throw validation(field, "Use at most " + max + " characters.");
		}
		return trimmed;
	}

	/** True when the HTML holds any visible text once its tags are removed. */
	static boolean hasText(String html) {
		return html != null && !html.replaceAll("<[^>]*>", " ").replace("&nbsp;", " ").isBlank();
	}

	/** SHA-256 of a value as hex, for the address hash that rate-limits likes. */
	static String hash(String value) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException exception) {
			throw new IllegalStateException(exception);
		}
	}

}
