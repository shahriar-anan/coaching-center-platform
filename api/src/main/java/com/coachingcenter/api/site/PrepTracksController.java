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
 * "What are you preparing for?" on the homepage. Anyone reads it; it is null until the Master Admin saves a version, and the
 * homepage then shows its built-in text. Only the Master Admin (SITE_NOTICE_PUBLISH) reads the staff copy, saves or resets it.
 */
@RestController
public class PrepTracksController {

	private final PrepTracksService tracks;

	private final PermissionChecker permissions;

	public PrepTracksController(PrepTracksService tracks, PermissionChecker permissions) {
		this.tracks = tracks;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/public/homepage/prep-tracks")
	public PrepTracksService.PrepTracks publicTracks() {
		return tracks.current();
	}

	@GetMapping("/api/v1/staff/homepage/prep-tracks")
	public PrepTracksService.PrepTracks staffTracks() {
		requirePublish();
		return tracks.current();
	}

	@PutMapping("/api/v1/staff/homepage/prep-tracks")
	public PrepTracksService.PrepTracks set(@RequestBody PrepTracksService.PrepTracks body) {
		requirePublish();
		return tracks.set(body, actorId());
	}

	@DeleteMapping("/api/v1/staff/homepage/prep-tracks")
	public ResponseEntity<Void> reset() {
		requirePublish();
		tracks.reset();
		return ResponseEntity.noContent().build();
	}

	private void requirePublish() {
		if (!permissions.has(Permissions.SITE_NOTICE_PUBLISH)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
	}

	private static UUID actorId() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		return authentication != null && authentication.getPrincipal() instanceof CurrentActor actor ? actor.userId() : null;
	}

}
