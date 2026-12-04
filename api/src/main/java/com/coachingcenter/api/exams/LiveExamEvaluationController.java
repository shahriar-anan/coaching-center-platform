package com.coachingcenter.api.exams;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.files.PdfViewCopies;

import tools.jackson.databind.JsonNode;

@RestController
public class LiveExamEvaluationController {

	private final LiveExamEvaluationService evaluations;

	private final LiveExamLeaderboardService leaderboards;

	private final LiveExamResultExportService resultExports;

	private final LiveExamInstructorService examInstructors;

	private final PermissionChecker permissions;

	private final PdfViewCopies viewCopies;

	private final AuditRecorder audit;

	public LiveExamEvaluationController(LiveExamEvaluationService evaluations, LiveExamLeaderboardService leaderboards,
			LiveExamResultExportService resultExports, LiveExamInstructorService examInstructors, PermissionChecker permissions,
			PdfViewCopies viewCopies, AuditRecorder audit) {
		this.viewCopies = viewCopies;
		this.evaluations = evaluations;
		this.leaderboards = leaderboards;
		this.resultExports = resultExports;
		this.examInstructors = examInstructors;
		this.permissions = permissions;
		this.audit = audit;
	}

	@PostMapping("/api/v1/live-exams/{id}/instructor")
	public ResponseEntity<LiveExamInstructorService.Assignment> assignToExam(@PathVariable UUID id,
			@RequestBody JsonNode body) {
		require(Permissions.LIVE_EXAM_ASSIGN);
		JsonNode instructorId = body.get("instructorId");
		if (instructorId == null || instructorId.isNull() || instructorId.asText().isBlank()) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
		UUID parsed;
		try {
			parsed = UUID.fromString(instructorId.asText());
		}
		catch (IllegalArgumentException exception) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
		return ResponseEntity.status(HttpStatus.CREATED).body(examInstructors.assign(id, parsed));
	}

	@DeleteMapping("/api/v1/live-exams/{id}/instructor")
	public ResponseEntity<Void> unassignFromExam(@PathVariable UUID id) {
		require(Permissions.LIVE_EXAM_ASSIGN);
		examInstructors.unassign(id);
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/api/v1/live-exam-modules/{moduleId}/submissions")
	public List<LiveExamEvaluationService.SubmissionView> list(@PathVariable UUID moduleId) {
		requireReader();
		return evaluations.list(moduleId, actor());
	}

	@GetMapping("/api/v1/live-exam-participants/{id}")
	public LiveExamEvaluationService.SubmissionView open(@PathVariable UUID id) {
		requireReader();
		return evaluations.open(id, actor());
	}

	/**
	 * The answer script. A large scan is served as its smaller viewing copy once one is ready; {@code original=true} sends
	 * the file exactly as uploaded (the Download button). The same holds for the other PDF reads below.
	 */
	@GetMapping("/api/v1/live-exam-participants/{id}/answer-pdf")
	public ResponseEntity<Resource> answerPdf(@PathVariable UUID id,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		requireReader();
		Path pdf = PdfResponses.choose(viewCopies, evaluations.answerPdf(id, actor()), original);
		return PdfResponses.body(PdfResponses.ok(pdf), pdf);
	}

	@GetMapping("/api/v1/live-exam-participants/{id}/evaluated-pdf")
	public ResponseEntity<Resource> staffEvaluatedPdf(@PathVariable UUID id,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		requireReader();
		Path pdf = PdfResponses.choose(viewCopies, evaluations.staffEvaluatedPdf(id, actor()), original);
		return PdfResponses.body(PdfResponses.ok(pdf), pdf);
	}

	/** The question paper this participant sat, which can differ from the exam's current paper (E29). */
	@GetMapping("/api/v1/live-exam-participants/{id}/question-pdf")
	public ResponseEntity<Resource> participantQuestionPdf(@PathVariable UUID id,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		requireReader();
		Path pdf = PdfResponses.choose(viewCopies, evaluations.participantQuestionPdf(id, actor()), original);
		return PdfResponses.body(PdfResponses.ok(pdf), pdf);
	}

	@PostMapping(value = "/api/v1/live-exam-participants/{id}/evaluation", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public LiveExamEvaluationService.SubmissionView evaluate(@PathVariable UUID id, @RequestParam("marks") int marks,
			@RequestParam(value = "comment", required = false) String comment,
			@RequestParam(value = "file", required = false) MultipartFile file) {
		require(Permissions.LIVE_EXAM_EVALUATE);
		return evaluations.evaluate(id, actor(), marks, comment, file);
	}

	@PostMapping("/api/v1/live-exam-participants/{id}/publish")
	public LiveExamEvaluationService.SubmissionView publish(@PathVariable UUID id) {
		require(Permissions.LIVE_EXAM_PUBLISH);
		return evaluations.publish(id, actor());
	}

	/** Releases the exam's results. `ready=true` releases only the papers the markers flagged ready. */
	@PostMapping("/api/v1/live-exams/{id}/publish-results")
	public LiveExamEvaluationService.PublishedCount publishResults(@PathVariable UUID id,
			@RequestParam(value = "ready", defaultValue = "false") boolean ready) {
		require(Permissions.LIVE_EXAM_PUBLISH);
		return evaluations.publishAll(id, actor(), ready);
	}

	@GetMapping("/api/v1/live-exams/{id}/release-status")
	public LiveExamEvaluationService.ReleaseStatus releaseStatus(@PathVariable UUID id) {
		require(Permissions.EXAM_READ);
		return evaluations.releaseStatus(id, actor());
	}

	/** The marker flags the paper ready for release. `DELETE` clears the flag. */
	@PostMapping("/api/v1/live-exam-participants/{id}/ready")
	public LiveExamEvaluationService.SubmissionView markReady(@PathVariable UUID id) {
		require(Permissions.LIVE_EXAM_EVALUATE);
		return evaluations.markReady(id, actor(), true);
	}

	@DeleteMapping("/api/v1/live-exam-participants/{id}/ready")
	public LiveExamEvaluationService.SubmissionView clearReady(@PathVariable UUID id) {
		require(Permissions.LIVE_EXAM_EVALUATE);
		return evaluations.markReady(id, actor(), false);
	}

	@GetMapping("/api/v1/live-exams/{id}/leaderboard")
	public LiveExamLeaderboardService.Leaderboard leaderboard(@PathVariable UUID id) {
		if (permissions.has(Permissions.LIVE_EXAM_EVALUATE) || permissions.has(Permissions.EXAM_READ)) {
			return leaderboards.board(id, actor(), true);
		}
		if (permissions.has(Permissions.LIVE_EXAM_BROWSE)) {
			return leaderboards.board(id, actor(), false);
		}
		throw denied();
	}

	/**
	 * The board as CSV, for Master Admin and System Admin only (an instructor or a student gets 403 even where the screen is
	 * open to them). Same rows as the page. The download is recorded in the audit log by exam id.
	 */
	@GetMapping("/api/v1/live-exams/{id}/leaderboard.csv")
	public ResponseEntity<byte[]> leaderboardCsv(@PathVariable UUID id) {
		CurrentActor actor = actor();
		if (actor.role() != Role.MASTER_ADMIN && actor.role() != Role.SYSTEM_ADMIN) {
			throw denied();
		}
		LiveExamLeaderboardService.Csv csv = leaderboards.csv(id, actor);
		audit.record(AuditRecorder.LIVE_EXAM_LEADERBOARD_EXPORTED, AuditRecorder.LIVE_EXAM_ENTITY, id);
		return ResponseEntity.ok()
			.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
			.header("Content-Disposition", "attachment; filename=\"" + csv.fileName() + "\"")
			.cacheControl(CacheControl.noCache().cachePrivate())
			.body(csv.bytes());
	}

	/** One admin result view as JSON (Master Admin and System Admin only). {@code view}: live, retaken, passed or failed. */
	@GetMapping("/api/v1/live-exams/{id}/results-export")
	public LiveExamResultExportService.Export resultExport(@PathVariable UUID id,
			@RequestParam(value = "view", required = false) String view) {
		return resultExports.export(id, actor(), view);
	}

	@GetMapping("/api/v1/live-exams/{id}/results-export.csv")
	public ResponseEntity<byte[]> resultExportCsv(@PathVariable UUID id,
			@RequestParam(value = "view", required = false) String view) {
		CurrentActor actor = actor();
		LiveExamResultExportService.Export export = resultExports.export(id, actor, view);
		return resultFile(id, export, resultExports.csv(export), "csv", MediaType.parseMediaType("text/csv; charset=UTF-8"));
	}

	@GetMapping("/api/v1/live-exams/{id}/results-export.pdf")
	public ResponseEntity<byte[]> resultExportPdf(@PathVariable UUID id,
			@RequestParam(value = "view", required = false) String view) throws IOException {
		CurrentActor actor = actor();
		LiveExamResultExportService.Export export = resultExports.export(id, actor, view);
		return resultFile(id, export, resultExports.pdf(export), "pdf", MediaType.APPLICATION_PDF);
	}

	/** Audited by exam id, with the view and format in the metadata. */
	private ResponseEntity<byte[]> resultFile(UUID id, LiveExamResultExportService.Export export,
			LiveExamResultExportService.ExportFile file, String format, MediaType type) {
		audit.record(AuditRecorder.LIVE_EXAM_LEADERBOARD_EXPORTED, AuditRecorder.LIVE_EXAM_ENTITY, id,
				"{\"view\":\"" + export.view() + "\",\"format\":\"" + format + "\"}");
		return ResponseEntity.ok()
			.contentType(type)
			.header("Content-Disposition", "attachment; filename=\"" + file.fileName() + "\"")
			.cacheControl(CacheControl.noCache().cachePrivate())
			.body(file.bytes());
	}

	/** The student's own marked PDF. {@code attempt} picks an attempt; without it, the latest released one. */
	@GetMapping("/api/v1/live-exams/{id}/evaluated-pdf")
	public ResponseEntity<Resource> evaluatedPdf(@PathVariable UUID id,
			@RequestParam(value = "attempt", required = false) Integer attempt,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		if (!permissions.has(Permissions.LIVE_EXAM_BROWSE)) {
			throw denied();
		}
		Path pdf = PdfResponses.choose(viewCopies, evaluations.evaluatedPdf(id, actor().userId(), attempt), original);
		return PdfResponses.body(PdfResponses.ok(pdf), pdf);
	}

	/** The student's own submitted answer script. {@code attempt} picks an attempt; without it, the latest one. */
	@GetMapping("/api/v1/live-exams/{id}/answer-pdf")
	public ResponseEntity<Resource> studentAnswerPdf(@PathVariable UUID id,
			@RequestParam(value = "attempt", required = false) Integer attempt,
			@RequestParam(value = "original", defaultValue = "false") boolean original) {
		if (!permissions.has(Permissions.LIVE_EXAM_BROWSE)) {
			throw denied();
		}
		Path pdf = PdfResponses.choose(viewCopies, evaluations.studentAnswerPdf(id, actor().userId(), attempt), original);
		return PdfResponses.body(PdfResponses.ok(pdf), pdf);
	}

	private void require(String permission) {
		if (!permissions.has(permission)) {
			throw denied();
		}
	}

	private void requireReader() {
		if (!permissions.has(Permissions.LIVE_EXAM_EVALUATE) && !permissions.has(Permissions.EXAM_READ)) {
			throw denied();
		}
	}

	private static ApiException denied() {
		return new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
	}

	private static CurrentActor actor() {
		var authentication = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

}
