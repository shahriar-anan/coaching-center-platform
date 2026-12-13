package com.coachingcenter.api.shop.engage;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.engage.ShopReviewService.Review;
import com.coachingcenter.api.shop.engage.ShopReviewService.ReviewInput;
import com.coachingcenter.api.shop.engage.ShopReviewService.ReviewPage;

/** Reviews of a book: the public list (open to all) and the student's own review (a sign-in; the default rule). */
@RestController
public class ShopReviewController {

	private final ShopReviewService reviews;

	public ShopReviewController(ShopReviewService reviews) {
		this.reviews = reviews;
	}

	@GetMapping("/api/v1/public/shop/books/{id}/reviews")
	public ReviewPage list(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page) {
		return reviews.list(id, page);
	}

	@PutMapping("/api/v1/shop/books/{id}/review")
	public Review write(@PathVariable UUID id, @RequestBody ReviewInput body) {
		return reviews.write(id, body);
	}

	@DeleteMapping("/api/v1/shop/books/{id}/review")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteOwn(@PathVariable UUID id) {
		reviews.deleteOwn(id);
	}

}
