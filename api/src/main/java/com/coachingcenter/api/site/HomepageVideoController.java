package com.coachingcenter.api.site;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * The homepage video. Anyone reads it (the homepage hero); only the Master Admin sets or removes it, from a YouTube link.
 */
@RestController
public class HomepageVideoController {

	private final HomepageVideoService video;

	private final PermissionChecker permissions;

	public HomepageVideoController(HomepageVideoService video, PermissionChecker permissions) {
		this.video = video;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/public/homepage-video")
	public HomepageVideoService.HomepageVideo publicVideo() {
		return video.current();
	}

	@GetMapping("/api/v1/staff/homepage-video")
	public HomepageVideoService.HomepageVideo staffVideo() {
		requireSiteSettings();
		return video.current();
	}

	@PutMapping("/api/v1/staff/homepage-video")
	public HomepageVideoService.HomepageVideo set(@RequestBody SetRequest request) {
		requireSiteSettings();
		return video.set(request == null ? null : request.url(), actorId());
	}

	@DeleteMapping("/api/v1/staff/homepage-video")
	public ResponseEntity<Void> remove() {
		requireSiteSettings();
		video.remove();
		return ResponseEntity.noContent().build();
	}

	private void requireSiteSettings() {
		if (!permissions.has(Permissions.SITE_SETTINGS)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
	}

	private static UUID actorId() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		return authentication != null && authentication.getPrincipal() instanceof CurrentActor actor ? actor.userId() : null;
	}

	/** The body of PUT: {@code {"url": "https://youtu.be/..."}}. */
	public record SetRequest(String url) {
	}

}
