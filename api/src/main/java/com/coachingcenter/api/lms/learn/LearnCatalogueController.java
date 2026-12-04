package com.coachingcenter.api.lms.learn;

import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The public catalogue, the course page, reviews, and a student's free enrolment and favourites (contracts section 3). */
@RestController
public class LearnCatalogueController {

	private final LearnCatalogueService catalogue;

	public LearnCatalogueController(LearnCatalogueService catalogue) {
		this.catalogue = catalogue;
	}

	@GetMapping("/api/v1/lms/categories")
	public List<LearnViews.Category> categories() {
		return catalogue.categories();
	}

	/** {@code branch=true} with a category also takes the courses of its subcategories, at any depth (V113). */
	@GetMapping("/api/v1/lms/courses")
	public List<LearnViews.Card> courses(@RequestParam(name = "category", required = false) String category,
			@RequestParam(name = "q", required = false) String query,
			@RequestParam(name = "branch", defaultValue = "false") boolean branch) {
		return catalogue.courses(category, query, branch);
	}

	@GetMapping("/api/v1/lms/courses/{id}")
	public LearnViews.Detail course(@PathVariable UUID id) {
		return catalogue.detail(id);
	}

	@GetMapping("/api/v1/lms/courses/{id}/reviews")
	public List<LearnViews.Review> reviews(@PathVariable UUID id) {
		return catalogue.reviews(id);
	}

	@PostMapping("/api/v1/lms/courses/{id}/enrol")
	public ResponseEntity<Void> enrol(@PathVariable UUID id) {
		catalogue.enrol(id);
		return ResponseEntity.noContent().build();
	}

	@PutMapping("/api/v1/me/favourites/courses/{id}")
	public ResponseEntity<Void> favourite(@PathVariable UUID id) {
		catalogue.favourite(id);
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping("/api/v1/me/favourites/courses/{id}")
	public ResponseEntity<Void> unfavourite(@PathVariable UUID id) {
		catalogue.unfavourite(id);
		return ResponseEntity.noContent().build();
	}

}
