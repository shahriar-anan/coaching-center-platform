package com.coachingcenter.api.lms.community;

import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.Permissions;

/** The course announcement routes (plan D17): the list for anyone with LMS_READ (own courses only for an Instructor), posting for LMS_QA_MODERATE. */
@RestController
public class LmsAnnouncementController {

	private final LmsAnnouncementService announcements;

	private final LmsCommunityGuard guard;

	public LmsAnnouncementController(LmsAnnouncementService announcements, LmsCommunityGuard guard) {
		this.announcements = announcements;
		this.guard = guard;
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}/announcements")
	public List<LmsAnnouncementService.Announcement> list(@PathVariable UUID id) {
		guard.require(Permissions.LMS_READ);
		return announcements.list(LmsCommunityGuard.actor(), id);
	}

	@PostMapping("/api/v1/staff/lms/courses/{id}/announcements")
	public ResponseEntity<Void> post(@PathVariable UUID id, @RequestBody LmsAnnouncementService.Fields body) {
		guard.require(Permissions.LMS_QA_MODERATE);
		announcements.post(LmsCommunityGuard.actor(), id, body);
		return ResponseEntity.noContent().build();
	}

}
