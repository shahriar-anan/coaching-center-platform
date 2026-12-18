package com.coachingcenter.api.site;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * The homepage videos. Anyone reads them (the homepage hero); only the Master Admin adds, orders or removes them, by YouTube link.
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
	public HomepageVideoService.HomepageVideos publicVideos() {
		return video.current();
	}

	@GetMapping("/api/v1/staff/homepage-video")
	public HomepageVideoService.HomepageVideos staffVideos() {
		requireSiteSettings();
		return video.current();
	}

	/** Adds one video at the end of the list. */
	@PutMapping("/api/v1/staff/homepage-video")
	public HomepageVideoService.HomepageVideos add(@RequestBody SetRequest request) {
		requireSiteSettings();
		return video.add(request == null ? null : request.url(), actorId());
	}

	/** Sets the show order: the video ids, first to last. */
	@PutMapping("/api/v1/staff/homepage-video/order")
	public HomepageVideoService.HomepageVideos reorder(@RequestBody OrderRequest request) {
		requireSiteSettings();
		return video.reorder(request == null ? null : request.ids(), actorId());
	}

	/** Takes one video off, by its YouTube id. */
	@DeleteMapping("/api/v1/staff/homepage-video")
	public HomepageVideoService.HomepageVideos remove(@RequestParam("videoId") String videoId) {
		requireSiteSettings();
		return video.remove(videoId, actorId());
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

	/** The body of PUT .../order: {@code {"ids": ["abc", "def"]}}. */
	public record OrderRequest(java.util.List<String> ids) {
	}

}
