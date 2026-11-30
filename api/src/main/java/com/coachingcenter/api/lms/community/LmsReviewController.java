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

/** The course review routes (plan D18): a student writes one, and staff with LMS_QA_MODERATE moderate them. */
@RestController
public class LmsReviewController {

	private final LmsReviewService reviews;

	private final LmsCommunityGuard guard;

	public LmsReviewController(LmsReviewService reviews, LmsCommunityGuard guard) {
		this.reviews = reviews;
		this.guard = guard;
	}

	/** A review: the stars (1 to 5) and an optional comment. */
	public record ReviewBody(Integer rating, String comment) {
	}

	/** A moderation: APPROVED or HIDDEN, and whether to feature an approved review with a comment. */
	public record ModerateBody(String status, Boolean featured) {
	}

	@PostMapping("/api/v1/me/lms/courses/{id}/review")
	public ResponseEntity<Void> review(@PathVariable UUID id, @RequestBody ReviewBody body) {
		reviews.review(LmsCommunityGuard.actor(), id, body == null ? null : body.rating(), body == null ? null : body.comment());
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}/reviews")
	public List<LmsReviewService.StaffReview> list(@PathVariable UUID id) {
		guard.require(Permissions.LMS_QA_MODERATE);
		return reviews.staffList(id);
	}

	@PostMapping("/api/v1/staff/lms/reviews/{id}/moderate")
	public ResponseEntity<Void> moderate(@PathVariable UUID id, @RequestBody ModerateBody body) {
		guard.require(Permissions.LMS_QA_MODERATE);
		reviews.moderate(LmsCommunityGuard.actor(), id, body == null ? null : body.status(), body != null && Boolean.TRUE.equals(body.featured()));
		return ResponseEntity.noContent().build();
	}

}
