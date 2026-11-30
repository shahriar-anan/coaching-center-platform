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

/**
 * The staff Q&amp;A routes (contracts section 3 and 4): the list of a course for anyone with LMS_READ (an Instructor sees their own
 * courses only), answers for LMS_QA_ANSWER, and hide or show for LMS_QA_MODERATE.
 */
@RestController
public class LmsStaffQuestionController {

	private final LmsQuestionService questions;

	private final LmsCommunityGuard guard;

	public LmsStaffQuestionController(LmsQuestionService questions, LmsCommunityGuard guard) {
		this.questions = questions;
		this.guard = guard;
	}

	/** The body of an answer: the text. */
	public record AnswerBody(String body) {
	}

	/** The body of a hide or show: the new state. */
	public record HiddenBody(boolean hidden) {
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}/questions")
	public List<LmsQuestionService.StaffQuestion> list(@PathVariable UUID id) {
		guard.require(Permissions.LMS_READ);
		return questions.staffList(LmsCommunityGuard.actor(), id);
	}

	@PostMapping("/api/v1/staff/lms/questions/{id}/answers")
	public ResponseEntity<Void> answer(@PathVariable UUID id, @RequestBody AnswerBody body) {
		guard.require(Permissions.LMS_QA_ANSWER);
		questions.answer(LmsCommunityGuard.actor(), id, body == null ? null : body.body());
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/questions/{id}/hide")
	public ResponseEntity<Void> hide(@PathVariable UUID id, @RequestBody HiddenBody body) {
		guard.require(Permissions.LMS_QA_MODERATE);
		questions.setHidden(LmsCommunityGuard.actor(), id, body != null && body.hidden());
		return ResponseEntity.noContent().build();
	}

}
