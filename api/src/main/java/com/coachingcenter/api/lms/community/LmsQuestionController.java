package com.coachingcenter.api.lms.community;

import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** The student's Q&amp;A routes under a class item (plan D16, contracts section 3). Every route is for a signed-in student. */
@RestController
public class LmsQuestionController {

	private final LmsQuestionService questions;

	public LmsQuestionController(LmsQuestionService questions) {
		this.questions = questions;
	}

	/** The body of a question: the text, trimmed by the service. */
	public record QuestionBody(String body) {
	}

	@GetMapping("/api/v1/me/lms/items/{id}/questions")
	public LmsQuestionService.QuestionList list(@PathVariable UUID id) {
		return questions.list(LmsCommunityGuard.actor(), id);
	}

	@PostMapping("/api/v1/me/lms/items/{id}/questions")
	public ResponseEntity<Void> ask(@PathVariable UUID id, @RequestBody QuestionBody body) {
		questions.ask(LmsCommunityGuard.actor(), id, body == null ? null : body.body());
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping("/api/v1/me/lms/questions/{id}")
	public ResponseEntity<Void> delete(@PathVariable UUID id) {
		questions.delete(LmsCommunityGuard.actor(), id);
		return ResponseEntity.noContent().build();
	}

}
