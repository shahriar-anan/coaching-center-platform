package com.coachingcenter.api.shop;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;

/** What every bookstore area shares: the signed-in user, the plain refusals and the text check. */
public final class ShopSupport {

	private ShopSupport() {
	}

	/** The signed-in actor, or null for a visitor. */
	public static CurrentActor actor() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		return null;
	}

	/** The signed-in user's id, or null for a visitor. */
	public static UUID actorIdOrNull() {
		CurrentActor actor = actor();
		return actor == null ? null : actor.userId();
	}

	/** The signed-in user's id, or a 401. */
	public static UUID actorId() {
		CurrentActor actor = actor();
		if (actor == null) {
			throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
		}
		return actor.userId();
	}

	public static ApiException denied() {
		return new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
	}

	public static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	public static ApiException validation(String field, String message) {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.",
				List.of(new FieldErrorDetail(field, message)));
	}

	public static ApiException tooLarge() {
		return new ApiException(ErrorCode.FILE_TOO_LARGE, HttpStatus.PAYLOAD_TOO_LARGE, "File is too large.");
	}

	/** A trimmed text, or null when blank. Longer than {@code max} is a field error; a blank required text is one too. */
	public static String text(String value, String field, int max, boolean required) {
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

}
