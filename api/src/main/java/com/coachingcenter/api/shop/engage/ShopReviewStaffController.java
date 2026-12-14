package com.coachingcenter.api.shop.engage;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.engage.ShopReviewModerationService.StaffReview;
import com.coachingcenter.api.shop.engage.ShopReviewModerationService.StaffReviewPage;

/** The staff side of reviews (contracts section 3.6). The permissions are checked in {@link ShopReviewModerationService}. */
@RestController
public class ShopReviewStaffController {

	private final ShopReviewModerationService moderation;

	public ShopReviewStaffController(ShopReviewModerationService moderation) {
		this.moderation = moderation;
	}

	/** The body of {@code POST .../feature}. */
	public record FeatureInput(Boolean featured) {
	}

	@GetMapping("/api/v1/staff/shop/reviews")
	public StaffReviewPage list(@RequestParam(required = false) String status, @RequestParam(required = false) UUID bookId,
			@RequestParam(defaultValue = "0") int page) {
		return moderation.list(status, bookId, page);
	}

	@PostMapping("/api/v1/staff/shop/reviews/{id}/approve")
	public StaffReview approve(@PathVariable UUID id) {
		return moderation.approve(id);
	}

	@PostMapping("/api/v1/staff/shop/reviews/{id}/hide")
	public StaffReview hide(@PathVariable UUID id) {
		return moderation.hide(id);
	}

	@PostMapping("/api/v1/staff/shop/reviews/{id}/feature")
	public StaffReview feature(@PathVariable UUID id, @RequestBody FeatureInput body) {
		if (body == null || body.featured() == null) {
			throw ShopSupport.validation("featured", "This is required.");
		}
		return moderation.feature(id, body.featured());
	}

	@DeleteMapping("/api/v1/staff/shop/reviews/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		moderation.delete(id);
	}

}
