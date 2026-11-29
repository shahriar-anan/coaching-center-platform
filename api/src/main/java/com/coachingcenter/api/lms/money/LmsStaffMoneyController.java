package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;

import tools.jackson.databind.JsonNode;

/**
 * The staff's money and access routes of a course (contracts sections 3 and 4): enrolments, office payments, reviews and voids, extension,
 * revocation, refunds, grants, and the lookups a grant needs. Permissions as the contract table: payments and the enrolment pages need
 * LMS_PAYMENT_RECORD (Master and System Admin), voids and reviews LMS_PAYMENT_VOID, grants, extension and revocation LMS_GRANT, refunds
 * LMS_REFUND.
 */
@RestController
public class LmsStaffMoneyController {

	private final PermissionChecker permissions;

	private final LmsStaffEnrolments enrolments;

	private final LmsOfficeService office;

	private final LmsGrantService grants;

	private final LmsPaymentReader payments;

	private final LmsStaffDirectory directory;

	public LmsStaffMoneyController(PermissionChecker permissions, LmsStaffEnrolments enrolments, LmsOfficeService office,
			LmsGrantService grants, LmsPaymentReader payments, LmsStaffDirectory directory) {
		this.permissions = permissions;
		this.enrolments = enrolments;
		this.office = office;
		this.grants = grants;
		this.payments = payments;
		this.directory = directory;
	}

	@GetMapping("/api/v1/staff/lms/courses/{id}/enrolments")
	public List<LmsStaffEnrolments.StaffRow> enrolments(@PathVariable UUID id) {
		require(Permissions.LMS_PAYMENT_RECORD);
		return enrolments.ofCourse(id);
	}

	/**
	 * One student's enrolments across the courses (G3, contracts 9.1). Money rows, so it needs LMS_PAYMENT_RECORD: the Master and System
	 * Admins have it, an Instructor (LMS_READ only) gets 403.
	 */
	@GetMapping("/api/v1/staff/lms/students/{id}/enrolments")
	public List<LmsStaffEnrolments.StudentRow> studentEnrolments(@PathVariable UUID id) {
		require(Permissions.LMS_PAYMENT_RECORD);
		return enrolments.ofStudent(id);
	}

	@GetMapping("/api/v1/staff/lms/enrolments/{id}")
	public LmsStaffEnrolments.StaffEnrolment enrolment(@PathVariable UUID id) {
		require(Permissions.LMS_PAYMENT_RECORD);
		Optional<LmsStaffEnrolments.StaffEnrolment> found = enrolments.detail(id);
		return found.orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found."));
	}

	@PostMapping("/api/v1/staff/lms/enrolments/{id}/payments")
	public ResponseEntity<Void> recordPayment(@PathVariable UUID id, @RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_PAYMENT_RECORD);
		office.recordPayment(id, actor.userId(), actor.role(), readPayment(body));
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/enrolments/{id}/extend")
	public ResponseEntity<Void> extend(@PathVariable UUID id, @RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_GRANT);
		LocalDate endsOn = body.has("endsOn") && !body.get("endsOn").isNull() ? day(body.get("endsOn").asText(), "endsOn") : null;
		office.extend(id, actor.userId(), endsOn);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/enrolments/{id}/revoke")
	public ResponseEntity<Void> revoke(@PathVariable UUID id, @RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_GRANT);
		office.revoke(id, actor.userId(), text(body, "reason"));
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/enrolments/{id}/refund")
	public ResponseEntity<Void> refund(@PathVariable UUID id, @RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_REFUND);
		BigDecimal amount = body.has("amount") && body.get("amount").isNumber() ? body.get("amount").decimalValue() : null;
		String method = text(body, "method");
		office.refund(id, actor.userId(), amount, text(body, "reason"), method == null || method.isBlank() ? "BANK" : method);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/payments/{id}/void")
	public ResponseEntity<Void> voidPayment(@PathVariable UUID id, @RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_PAYMENT_VOID);
		office.voidPayment(id, actor.userId(), text(body, "reason"));
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/lms/payments/{id}/reviewed")
	public ResponseEntity<Void> reviewed(@PathVariable UUID id) {
		CurrentActor actor = require(Permissions.LMS_PAYMENT_VOID);
		office.markReviewed(id, actor.userId());
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/api/v1/staff/lms/payments")
	public List<LmsPaymentReader.StaffPayment> payments(@RequestParam(required = false) String review) {
		require(Permissions.LMS_PAYMENT_RECORD);
		return payments.forStaff(review);
	}

	@PostMapping("/api/v1/staff/lms/grants")
	public LmsGrantService.Result grant(@RequestBody JsonNode body) {
		CurrentActor actor = require(Permissions.LMS_GRANT);
		return grants.grant(uuid(body, "courseId"), readTarget(body, actor.userId()), readMoney(body));
	}

	@GetMapping("/api/v1/staff/lms/students")
	public List<LmsStaffDirectory.StudentHit> students(@RequestParam(required = false) String q) {
		require(Permissions.LMS_GRANT);
		return directory.students(q);
	}

	@GetMapping("/api/v1/staff/lms/batches")
	public List<LmsStaffDirectory.BatchHit> batches() {
		require(Permissions.LMS_GRANT);
		return directory.batches();
	}

	/** The signed-in staff member, when they hold the permission; 403 without it, 401 when nobody is signed in. */
	private CurrentActor require(String permission) {
		CurrentActor actor = actor();
		if (!permissions.has(permission)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
		return actor;
	}

	private static CurrentActor actor() {
		var authentication = SecurityContextHolder.getContext().getAuthentication();
		if (authentication != null && authentication.getPrincipal() instanceof CurrentActor actor) {
			return actor;
		}
		throw new ApiException(ErrorCode.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED, "Authentication is required.");
	}

	private LmsOfficeService.LmsRecordPaymentInput readPayment(JsonNode body) {
		BigDecimal amount = body.has("amount") && body.get("amount").isNumber() ? body.get("amount").decimalValue() : null;
		return new LmsOfficeService.LmsRecordPaymentInput(amount, text(body, "method"), optional(body, "reference"),
				day(text(body, "paidOn"), "paidOn"), optional(body, "note"));
	}

	private LmsGrantService.Target readTarget(JsonNode body, UUID actorId) {
		JsonNode target = body.get("target");
		if (target == null || !target.isObject()) {
			throw validation("target");
		}
		String kind = text(target, "kind");
		if ("STUDENT".equals(kind)) {
			return new LmsGrantService.Target(uuid(target, "studentId"), null, actorId);
		}
		if ("BATCH".equals(kind)) {
			return new LmsGrantService.Target(null, uuid(target, "batchId"), actorId);
		}
		throw validation("target");
	}

	private LmsGrantService.Money readMoney(JsonNode body) {
		JsonNode money = body.get("money");
		if (money == null || !money.isObject()) {
			throw validation("money");
		}
		String kind = text(money, "kind");
		if ("FREE".equals(kind)) {
			return new LmsGrantService.Money(true, null, null);
		}
		if (!"PRICE".equals(kind)) {
			throw validation("money");
		}
		BigDecimal total = money.has("total") && money.get("total").isNumber() ? money.get("total").decimalValue() : null;
		List<LmsGrantService.Money.Part> parts = new ArrayList<>();
		JsonNode list = money.get("parts");
		if (list != null && list.isArray()) {
			for (JsonNode part : list) {
				BigDecimal amount = part.has("amount") && part.get("amount").isNumber() ? part.get("amount").decimalValue() : null;
				parts.add(new LmsGrantService.Money.Part(amount, day(text(part, "dueOn"), "dueOn")));
			}
		}
		return new LmsGrantService.Money(false, total, parts.isEmpty() ? null : parts);
	}

	private static UUID uuid(JsonNode body, String field) {
		String value = text(body, field);
		try {
			return UUID.fromString(value);
		}
		catch (IllegalArgumentException exception) {
			throw validation(field);
		}
	}

	private static LocalDate day(String value, String field) {
		try {
			return LocalDate.parse(value);
		}
		catch (DateTimeParseException | NullPointerException exception) {
			throw validation(field);
		}
	}

	/** A required text field; blank or missing is a validation error. */
	private static String text(JsonNode body, String field) {
		JsonNode node = body == null ? null : body.get(field);
		if (node == null || node.isNull() || node.asText().isBlank()) {
			throw validation(field);
		}
		return node.asText().trim();
	}

	private static String optional(JsonNode body, String field) {
		JsonNode node = body.get(field);
		return node == null || node.isNull() || node.asText().isBlank() ? null : node.asText().trim();
	}

	private static ApiException validation(String field) {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.",
				List.of(new FieldErrorDetail(field, "The value is not valid.")));
	}

}
