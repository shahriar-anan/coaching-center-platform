package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.staffnotifications.StaffNotificationWriter;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * The staff's money and access writes (contracts section 3, money and access; plan sections 7 and 10): an office payment, void, review,
 * extension, revocation and refund. Each writes an audit row and then brings the course's exam grants into line (plan section 6).
 */
@Service
public class LmsOfficeService {

	/** The methods a staff member records a payment by (SSLCommerz is online only). */
	static final Set<String> OFFICE_METHODS = Set.of("CASH", "BKASH", "NAGAD", "ROCKET", "BANK");

	/** An office payment's reference, as offline fees require it: 1 to 100 printable characters, no accents. */
	static final java.util.regex.Pattern REFERENCE = java.util.regex.Pattern.compile("^[\\x20-\\x7E]{1,100}$");

	/** Audit actions and entity types of the course's money (AuditRecorder takes free text). */
	static final String ACTION_PAYMENT_RECORD = "LMS_PAYMENT_RECORD";

	static final String ACTION_PAYMENT_VOID = "LMS_PAYMENT_VOID";

	static final String ACTION_PAYMENT_REVIEW = "LMS_PAYMENT_REVIEW";

	static final String ACTION_EXTEND = "LMS_ENROLMENT_EXTEND";

	static final String ACTION_REVOKE = "LMS_ENROLMENT_REVOKE";

	static final String ACTION_REFUND = "LMS_ENROLMENT_REFUND";

	static final String ENTITY_PAYMENT = "LMS_PAYMENT";

	static final String ENTITY_ENROLMENT = "LMS_ENROLMENT";

	/** The revoke reason of an enrolment a refund ended. */
	static final String REFUNDED_REASON = "Refunded";

	private final JdbcTemplate jdbc;

	private final LmsEnrolmentReader enrolments;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final StaffNotificationWriter staffNotices;

	private final LmsAfterCommit afterCommit;

	private final AuditRecorder audit;

	private final Clock clock;

	public LmsOfficeService(JdbcTemplate jdbc, LmsEnrolmentReader enrolments, LmsExamGrants examGrants, LmsNotices notices,
			LmsAfterCommit afterCommit, StaffNotificationWriter staffNotices, AuditRecorder audit, Clock clock) {
		this.jdbc = jdbc;
		this.enrolments = enrolments;
		this.examGrants = examGrants;
		this.notices = notices;
		this.staffNotices = staffNotices;
		this.afterCommit = afterCommit;
		this.audit = audit;
		this.clock = clock;
	}

	/**
	 * An office payment against an enrolment. The amount is at least 0.01 and at most what is still due; the day is today or earlier; a
	 * reference is required, as for offline fees. A
	 * System Admin's entry waits for the Master Admin to review it (D7); either way the enrolment is brought into line at once.
	 */
	@Transactional
	public UUID recordPayment(UUID enrolmentId, UUID actorId, Role role, LmsRecordPaymentInput input) {
		LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(enrolmentId).orElseThrow(LmsOrderQuote::notFound);
		if (enrolment.revokedAt() != null) {
			throw LmsErrors.refuse("enrolmentRevoked");
		}
		if (input.amount() == null || input.amount().signum() <= 0) {
			throw LmsErrors.refuse("amount");
		}
		LmsStanding.Standing standing = enrolments.standingOf(enrolment);
		if (input.amount().compareTo(standing.due()) > 0) {
			throw LmsErrors.refuse("amountOverDue");
		}
		LocalDate today = LmsStanding.dhakaToday(clock);
		if (input.paidOn() == null || input.paidOn().isAfter(today)) {
			throw LmsErrors.refuse("paidOnFuture");
		}
		String method = input.method() == null ? "" : input.method();
		if (!OFFICE_METHODS.contains(method)) {
			throw validation("method");
		}
		String reference = blankToNull(input.reference());
		if (reference == null || !REFERENCE.matcher(reference).matches()) {
			throw LmsErrors.refuse("referenceRequired");
		}
		boolean toReview = role == Role.SYSTEM_ADMIN;
		UUID paymentId = UUID.randomUUID();
		String receipt = receiptNo(clock.instant());
		jdbc.update("""
				insert into lms_payments (id, enrolment_id, amount, method, reference, paid_on, receipt_no, note, refund,
				    recorded_by, recorded_by_role, review_status)
				values (?, ?, ?, ?, ?, ?, ?, ?, false, ?, ?, ?)
				""", paymentId, enrolmentId, input.amount().setScale(2, RoundingMode.HALF_UP), method, reference,
				input.paidOn(), receipt, blankToNull(input.note()), actorId, role.name(), toReview ? "TO_REVIEW" : "NONE");
		audit.record(ACTION_PAYMENT_RECORD, ENTITY_PAYMENT, paymentId);
		examGrants.sync(enrolmentId);
		afterCommit.run(() -> {
			notices.paymentReceived(paymentId);
			if (toReview) {
				notices.paymentToReview(paymentId);
			}
		});
		return paymentId;
	}

	/**
	 * Corrects an office payment (Payment records, kind COURSE, once the Master Admin has approved the correction or at once for the Master
	 * Admin). The amount may grow only by what the enrolment still owes, that is its due plus the old amount; the day is today or earlier.
	 * Online payments, refunds and voided payments are not corrected here. The enrolment is brought into line in the same transaction.
	 */
	@Transactional
	public void correctPayment(UUID paymentId, BigDecimal amount, LocalDate paidOn, String method, String reference, String note) {
		List<Map<String, Object>> rows = jdbc.queryForList(
				"select enrolment_id, amount, method, refund, voided_at from lms_payments where id = ? for update", paymentId);
		if (rows.isEmpty() || Boolean.TRUE.equals(rows.get(0).get("refund"))) {
			throw LmsOrderQuote.notFound();
		}
		if ("SSLCOMMERZ".equals(rows.get(0).get("method"))) {
			throw new ApiException(ErrorCode.ADMISSION_STATE, HttpStatus.CONFLICT, "An online payment cannot be corrected here.");
		}
		if (rows.get(0).get("voided_at") != null) {
			throw new ApiException(ErrorCode.ADMISSION_STATE, HttpStatus.CONFLICT, "A voided payment cannot be corrected.");
		}
		if (amount == null || amount.signum() <= 0) {
			throw validation("amount");
		}
		if (paidOn == null || paidOn.isAfter(LmsStanding.dhakaToday(clock))) {
			throw LmsErrors.refuse("paidOnFuture");
		}
		if (method == null || !OFFICE_METHODS.contains(method)) {
			throw validation("method");
		}
		UUID enrolmentId = (UUID) rows.get(0).get("enrolment_id");
		BigDecimal oldAmount = (BigDecimal) rows.get(0).get("amount");
		LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(enrolmentId).orElseThrow(LmsOrderQuote::notFound);
		BigDecimal room = enrolments.standingOf(enrolment).due().add(oldAmount);
		if (amount.compareTo(room) > 0) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "The amount is more than is owed.",
					List.of(new FieldErrorDetail("amount", "The most this payment can be is BDT " + room.toPlainString() + ".")));
		}
		if (enrolments.paid(enrolmentId).subtract(oldAmount).add(amount).signum() < 0) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "The amount is less than was refunded.",
					List.of(new FieldErrorDetail("amount", "This payment cannot go below what has been refunded.")));
		}
		jdbc.update("update lms_payments set amount = ?, paid_on = ?, method = ?, reference = ?, note = ? where id = ?",
				amount.setScale(2, RoundingMode.HALF_UP), paidOn, method, blankToNull(reference), blankToNull(note), paymentId);
		examGrants.sync(enrolmentId);
	}

	/** Voids a payment with a reason (Master Admin). A waiting review is marked reviewed; the enrolment is brought into line. */
	@Transactional
	public void voidPayment(UUID paymentId, UUID actorId, String reason) {
		UUID enrolmentId = enrolmentOf(paymentId);
		String text = blankToNull(reason);
		if (text == null) {
			throw LmsErrors.refuse("reasonRequired");
		}
		Map<String, Object> payment = jdbc.queryForMap("select amount, refund, voided_at from lms_payments where id = ?", paymentId);
		if (payment.get("voided_at") == null && !Boolean.TRUE.equals(payment.get("refund"))
				&& enrolments.paid(enrolmentId).subtract((BigDecimal) payment.get("amount")).signum() < 0) {
			// The money was refunded: voiding this payment would leave less paid than was given back.
			throw LmsErrors.refuse("voidAfterRefund");
		}
		jdbc.update("""
				update lms_payments
				set voided_at = now(), voided_by = ?, void_reason = ?,
				    review_status = case when review_status = 'TO_REVIEW' then 'REVIEWED' else review_status end
				where id = ? and voided_at is null
				""", actorId, text, paymentId);
		audit.record(ACTION_PAYMENT_VOID, ENTITY_PAYMENT, paymentId);
		staffNotices.complete(StaffTasks.coursePayment(paymentId));
		examGrants.sync(enrolmentId);
	}

	/** Marks a System Admin's office payment as reviewed (Master Admin). */
	@Transactional
	public void markReviewed(UUID paymentId, UUID actorId) {
		enrolmentOf(paymentId);
		jdbc.update("update lms_payments set review_status = 'REVIEWED', reviewed_by = ?, reviewed_at = now() where id = ?",
				actorId, paymentId);
		audit.record(ACTION_PAYMENT_REVIEW, ENTITY_PAYMENT, paymentId);
		staffNotices.complete(StaffTasks.coursePayment(paymentId));
	}

	/** Changes when the enrolment's access ends: the day's last day in Dhaka, or no end. A day already past is refused. */
	@Transactional
	public void extend(UUID enrolmentId, UUID actorId, LocalDate endsOn) {
		enrolments.byId(enrolmentId).orElseThrow(LmsOrderQuote::notFound);
		if (endsOn != null && endsOn.isBefore(LmsStanding.dhakaToday(clock))) {
			throw LmsErrors.refuse("extendPast");
		}
		Timestamp end = endsOn == null ? null : Timestamp.from(LmsStanding.endOfDhakaDay(endsOn));
		jdbc.update("""
				update lms_enrolments set access_ends_at = ?, extended_by = ?, extended_at = now(), updated_at = now(),
				    version = version + 1
				where id = ?
				""", end, actorId, enrolmentId);
		audit.record(ACTION_EXTEND, ENTITY_ENROLMENT, enrolmentId);
		examGrants.sync(enrolmentId);
	}

	/** Revokes the enrolment with a reason (Master Admin, as the grants page): access and the course's grants go. */
	@Transactional
	public void revoke(UUID enrolmentId, UUID actorId, String reason) {
		enrolments.byId(enrolmentId).orElseThrow(LmsOrderQuote::notFound);
		String text = blankToNull(reason);
		if (text == null) {
			throw LmsErrors.refuse("reasonRequired");
		}
		jdbc.update("""
				update lms_enrolments set revoked_at = now(), revoked_by = ?, revoke_reason = ?, updated_at = now(), version = version + 1
				where id = ? and revoked_at is null
				""", actorId, text, enrolmentId);
		audit.record(ACTION_REVOKE, ENTITY_ENROLMENT, enrolmentId);
		examGrants.sync(enrolmentId);
	}

	/**
	 * Records a refund that was already made by hand (plan 5.2): a refund row for the amount, then the enrolment is revoked. The amount is
	 * at least 0.01 and at most what has been paid.
	 */
	@Transactional
	public void refund(UUID enrolmentId, UUID actorId, BigDecimal amount, String reason) {
		refund(enrolmentId, actorId, amount, reason, "BANK");
	}

	/** A refund with the way the money went back, one of the office methods. */
	@Transactional
	public void refund(UUID enrolmentId, UUID actorId, BigDecimal amount, String reason, String method) {
		LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(enrolmentId).orElseThrow(LmsOrderQuote::notFound);
		String text = blankToNull(reason);
		if (text == null) {
			throw LmsErrors.refuse("reasonRequired");
		}
		if (method == null || !OFFICE_METHODS.contains(method)) {
			throw validation("method");
		}
		BigDecimal paid = enrolments.paid(enrolment.id());
		if (amount == null || amount.signum() <= 0 || amount.compareTo(paid) > 0) {
			throw LmsErrors.refuse("refundAmount");
		}
		LocalDate today = LmsStanding.dhakaToday(clock);
		jdbc.update("""
				insert into lms_payments (id, enrolment_id, amount, method, reference, paid_on, receipt_no, refund, recorded_by,
				    recorded_by_role, review_status)
				values (?, ?, ?, ?, ?, ?, ?, true, ?, 'MASTER_ADMIN', 'NONE')
				""", UUID.randomUUID(), enrolmentId, amount.setScale(2, RoundingMode.HALF_UP), method, text, today,
				receiptNo(clock.instant()), actorId);
		jdbc.update("""
				update lms_enrolments set revoked_at = now(), revoked_by = ?, revoke_reason = ?, updated_at = now(), version = version + 1
				where id = ? and revoked_at is null
				""", actorId, REFUNDED_REASON, enrolmentId);
		audit.record(ACTION_REFUND, ENTITY_ENROLMENT, enrolmentId);
		examGrants.sync(enrolmentId);
	}

	/** The enrolment a payment belongs to; 404 for no such payment. */
	private UUID enrolmentOf(UUID paymentId) {
		List<UUID> rows = jdbc.query("select enrolment_id from lms_payments where id = ?", (rs, rowNum) -> rs.getObject(1, UUID.class),
				paymentId);
		if (rows.isEmpty()) {
			throw LmsOrderQuote.notFound();
		}
		return rows.get(0);
	}

	/** A receipt number, CR-year-number, as the course payments make them (see LmsOrderTx). */
	String receiptNo(Instant now) {
		Long number = jdbc.queryForObject("select nextval('lms_receipt_seq')", Long.class);
		int year = LmsStanding.dhakaDay(now).getYear();
		return "CR-" + year + "-" + String.format(Locale.ROOT, "%06d", number == null ? 0L : number);
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static ApiException validation(String field) {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.",
				List.of(new FieldErrorDetail(field, "The value is not valid.")));
	}

	/** An office payment as the staff form sends it (types.ts {@code LmsRecordPayment}); {@code paidOn} is a Dhaka day. */
	public record LmsRecordPaymentInput(BigDecimal amount, String method, String reference, LocalDate paidOn, String note) {
	}

}
