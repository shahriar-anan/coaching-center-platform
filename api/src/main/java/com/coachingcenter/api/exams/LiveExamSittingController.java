package com.coachingcenter.api.exams;

import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.web.PageResponse;
import com.coachingcenter.api.files.PdfViewCopies;

import tools.jackson.databind.JsonNode;

@RestController
public class LiveExamSittingController {

	private final LiveExamSittingService sittings;

	private final LiveExamService exams;

	private final LiveExamEvaluationService evaluations;

	private final PermissionChecker permissions;

	private final AppProperties appProperties;

	private final PdfViewCopies viewCopies;

	public LiveExamSittingController(LiveExamSittingService sittings, LiveExamService exams,
			LiveExamEvaluationService evaluations, PermissionChecker permissions, AppProperties appProperties,
			PdfViewCopies viewCopies) {
		this.viewCopies = viewCopies;
		this.sittings = sittings;
		this.exams = exams;
		this.evaluations = evaluations;
		this.permissions = permissions;
		this.appProperties = appProperties;
	}

	@GetMapping("/api/v1/me/exam-routine")
	public PageResponse<LiveExamService.RoutineView> routine(@PageableDefault(size = 20) Pageable pageable) {
		requireStudent();
		return PageResponse.from(exams.routine(actorId(), pageable));
	}

	/** Every exam the student has sat, one row each, newest first. {@code examType} narrows it to MCQ or WRITTEN. */
	@GetMapping("/api/v1/me/exam-results")
	public PageResponse<LiveExamSittingService.MyExamResult> myResults(
			@RequestParam(value = "examType", required = false) String examType,
			@PageableDefault(size = 20) Pageable pageable) {
		requireStudent();
		return sittings.myResults(actorId(), examType, pageable);
	}

	@PostMapping("/api/v1/live-exams/{id}/take")
	public LiveExamSittingService.TakeView take(@PathVariable UUID id, @RequestBody(required = false) JsonNode body) {
		requireStudent();
		return sittings.take(id, actorId(), body);
	}

	@PostMapping("/api/v1/live-exams/{id}/retake")
	public LiveExamSittingService.TakeView retake(@PathVariable UUID id) {
		requireStudent();
		return sittings.retake(id, actorId());
	}

	@PutMapping("/api/v1/live-exams/{id}/answers")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void saveAnswers(@PathVariable UUID id, @RequestBody JsonNode body) {
		requireStudent();
		sittings.saveAnswers(id, actorId(), body);
	}

	/** One question. {@code confirm} makes a multi-answer question final when "answers can be changed" is off. */
	@PutMapping("/api/v1/live-exams/{id}/answers/{questionId}")
	public LiveExamSittingService.SavedAnswer saveAnswer(@PathVariable UUID id, @PathVariable UUID questionId,
			@RequestBody JsonNode body) {
		requireStudent();
		return sittings.saveAnswer(id, actorId(), questionId, body);
	}

	@PostMapping("/api/v1/live-exams/{id}/submit")
	public LiveExamSittingService.PostedResult submit(@PathVariable UUID id) {
		requireStudent();
		return sittings.submit(id, actorId());
	}

	/** The latest attempt's result, or the one named by {@code attempt}. */
	@GetMapping("/api/v1/live-exams/{id}/result")
	public LiveExamSittingService.ReviewedResult result(@PathVariable UUID id,
			@RequestParam(value = "attempt", required = false) Integer attempt) {
		requireStudent();
		return sittings.result(id, actorId(), attempt);
	}

	@GetMapping("/api/v1/live-exams/{id}/attempts")
	public List<LiveExamSittingService.AttemptView> attempts(@PathVariable UUID id) {
		requireStudent();
		return sittings.attempts(id, actorId());
	}

	/**
	 * A student reads the paper of their own open sitting. Staff read the exam's published paper, or the one a participant
	 * sat when {@code participantId} names them (E29).
	 */
	@GetMapping("/api/v1/live-exams/{id}/question-pdf")
	public ResponseEntity<Resource> questionPdf(@PathVariable UUID id,
			@RequestParam(value = "participantId", required = false) UUID participantId,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		Path stored;
		if (permissions.has(Permissions.EXAM_READ) || permissions.has(Permissions.LIVE_EXAM_EVALUATE)) {
			stored = evaluations.questionPdf(id, actor(), participantId);
		}
		else {
			requireStudent();
			stored = sittings.questionPdf(id, actorId());
		}
		return privatePdf(PdfResponses.choose(viewCopies, stored, original));
	}

	/**
	 * The question paper the student sat, for the result page, once the exam has ended. It is view only: the original is never
	 * offered for download, and the response is inline and not cached.
	 */
	@GetMapping("/api/v1/live-exams/{id}/my-question-pdf")
	public ResponseEntity<Resource> myQuestionPdf(@PathVariable UUID id) {
		requireStudent();
		return privatePdf(PdfResponses.choose(viewCopies, sittings.pastQuestionPdf(id, actorId()), false));
	}

	/** A PDF only the signed-in reader may see: shown inline, never cached, only framed by our own sites. */
	private ResponseEntity<Resource> privatePdf(Path pdf) {
		return PdfResponses.body(PdfResponses.ok(pdf)
			.header(HttpHeaders.CONTENT_DISPOSITION, "inline")
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.header("X-Content-Type-Options", "nosniff")
			.header("Content-Security-Policy", frameAncestors()), pdf);
	}

	/** Saves or replaces the draft answer script of the open written sitting. It is submitted at Submit, or at the deadline. */
	@org.springframework.web.bind.annotation.PutMapping(value = "/api/v1/live-exams/{id}/answer-draft",
			consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public LiveExamSittingService.DraftView saveDraft(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		requireStudent();
		return sittings.saveDraft(id, actorId(), file);
	}

	/** The student's draft answer script, so they can check it before they submit. */
	@GetMapping("/api/v1/live-exams/{id}/answer-draft")
	public ResponseEntity<Resource> draft(@PathVariable UUID id,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		requireStudent();
		return privatePdf(PdfResponses.choose(viewCopies, sittings.draftPdf(id, actorId()), original));
	}

	@PostMapping(value = "/api/v1/live-exams/{id}/answer-pdf", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void uploadAnswer(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		requireStudent();
		sittings.uploadAnswer(id, actorId(), file);
	}

	private String frameAncestors() {
		StringBuilder policy = new StringBuilder("frame-ancestors 'self'");
		if (appProperties.cors() != null && appProperties.cors().allowedOrigins() != null) {
			for (String origin : appProperties.cors().allowedOrigins()) {
				if (origin != null && !origin.isBlank()) {
					policy.append(' ').append(origin.trim());
				}
			}
		}
		return policy.toString();
	}

	private void requireStudent() {
		if (!permissions.has(Permissions.LIVE_EXAM_BROWSE)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
	}

	private static UUID actorId() {
		return actor().userId();
	}

	private static CurrentActor actor() {
		var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

}
