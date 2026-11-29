package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.users.StudentProfile;
import com.coachingcenter.api.users.StudentProfileRepository;

/** The payments of a student's enrolments, and the data of a receipt. Staff lists of payments are read by the staff area. */
@Component
public class LmsPaymentReader {

	/**
	 * The recorder's name (G6, as Payment records): the staff profile's full name, empty when there is none, and null for an online
	 * payment, which has no recorder.
	 */
	private static final String RECORDED_BY_NAME = "case when p.recorded_by is null then null else coalesce(ap.full_name, '') end as recorded_by_name";

	private static final String PAYMENT_COLUMNS = """
			select p.id, p.enrolment_id, e.course_id, c.title_en, c.title_bn, p.amount, p.method, p.reference, p.paid_on,
			       p.receipt_no, p.recorded_by_role, p.review_status, p.voided_at, p.void_reason, p.refund,
			       %s
			from lms_payments p
			join lms_enrolments e on e.id = p.enrolment_id
			join lms_courses c on c.id = e.course_id
			left join admin_profiles ap on ap.user_id = p.recorded_by
			""".formatted(RECORDED_BY_NAME);

	/** The staff list's columns: a payment, the student's phone and profile name (for the name the list shows). */
	private static final String STAFF_COLUMNS = """
			select p.id, p.enrolment_id, e.course_id, c.title_en, c.title_bn, p.amount, p.method, p.reference, p.paid_on,
			       p.receipt_no, p.recorded_by_role, p.review_status, p.voided_at, p.void_reason, p.refund,
			       %s,
			       e.student_id, u.phone, pr.full_name
			from lms_payments p
			join lms_enrolments e on e.id = p.enrolment_id
			join lms_courses c on c.id = e.course_id
			join users u on u.id = e.student_id
			left join student_profiles pr on pr.user_id = e.student_id
			left join admin_profiles ap on ap.user_id = p.recorded_by
			""".formatted(RECORDED_BY_NAME);

	private final JdbcTemplate jdbc;

	private final LmsEnrolmentReader enrolments;

	private final StudentProfileRepository profiles;

	public LmsPaymentReader(JdbcTemplate jdbc, LmsEnrolmentReader enrolments, StudentProfileRepository profiles) {
		this.jdbc = jdbc;
		this.enrolments = enrolments;
		this.profiles = profiles;
	}

	/**
	 * The student's own payments, newest first, voided ones included (the student sees them as voided). A student is not told which
	 * staff member took a payment: {@code recordedBy} is null.
	 */
	@Transactional(readOnly = true)
	public List<LmsPaymentView> ofStudent(UUID studentId) {
		return jdbc.query(PAYMENT_COLUMNS + " where e.student_id = ? order by p.paid_on desc, p.receipt_no desc",
				(rs, rowNum) -> withoutRecorder(view(rs)), studentId);
	}

	/** The payments of one enrolment, newest first, voided ones included (the staff enrolment page). */
	@Transactional(readOnly = true)
	public List<LmsPaymentView> ofEnrolment(UUID enrolmentId) {
		return jdbc.query(PAYMENT_COLUMNS + " where p.enrolment_id = ? order by p.paid_on desc, p.receipt_no desc",
				(rs, rowNum) -> view(rs), enrolmentId);
	}

	/**
	 * The payments for the staff list, newest first, with the student's name: all of them, or only those with the review status given
	 * (for example TO_REVIEW).
	 */
	@Transactional(readOnly = true)
	public List<StaffPayment> forStaff(String review) {
		boolean filter = review != null && !review.isBlank();
		String sql = STAFF_COLUMNS + (filter ? " where p.review_status = ?" : "") + " order by p.paid_on desc, p.receipt_no desc";
		if (filter) {
			return jdbc.query(sql, (rs, rowNum) -> staffRow(rs), review.trim());
		}
		return jdbc.query(sql, (rs, rowNum) -> staffRow(rs));
	}

	private static LmsPaymentView withoutRecorder(LmsPaymentView payment) {
		return new LmsPaymentView(payment.id(), payment.enrolmentId(), payment.courseId(), payment.courseTitleEn(),
				payment.courseTitleBn(), payment.amount(), payment.method(), payment.reference(), payment.paidOn(),
				payment.receiptNo(), null, payment.recordedByRole(), payment.reviewStatus(), payment.voidedAt(), payment.voidReason(),
				payment.refund());
	}

	private static StaffPayment staffRow(ResultSet rs) throws SQLException {
		LmsPaymentView payment = view(rs);
		String name = rs.getString("full_name");
		String phone = rs.getString("phone");
		LmsStaffEnrolments.StudentRef student = new LmsStaffEnrolments.StudentRef(rs.getObject("student_id", UUID.class), phone,
				name == null || name.isBlank() ? phone : name);
		return new StaffPayment(payment.id(), payment.enrolmentId(), payment.courseId(), payment.courseTitleEn(),
				payment.courseTitleBn(), payment.amount(), payment.method(), payment.reference(), payment.paidOn(),
				payment.receiptNo(), payment.recordedBy(), payment.recordedByRole(), payment.reviewStatus(), payment.voidedAt(),
				payment.voidReason(), payment.refund(), student);
	}

	/** One payment of the student, or empty. Another student's payment is empty too. */
	@Transactional(readOnly = true)
	public Optional<LmsPaymentView> ofStudent(UUID paymentId, UUID studentId) {
		List<LmsPaymentView> rows = jdbc.query(PAYMENT_COLUMNS + " where p.id = ? and e.student_id = ?",
				(rs, rowNum) -> withoutRecorder(view(rs)), paymentId, studentId);
		return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
	}

	/**
	 * The receipt of one of the student's payments: the payment, the student's name, what the enrolment has paid in all, and what it
	 * still owes. A voided payment and a refund have no receipt (404).
	 */
	@Transactional(readOnly = true)
	public Receipt receipt(UUID paymentId, UUID studentId) {
		LmsPaymentView payment = ofStudent(paymentId, studentId).orElseThrow(LmsPaymentReader::notFound);
		if (payment.voidedAt() != null || payment.refund()) {
			throw notFound();
		}
		UUID enrolmentId = payment.enrolmentId();
		LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(enrolmentId).orElseThrow(LmsPaymentReader::notFound);
		LmsStanding.Standing standing = enrolments.standingOf(enrolment);
		StudentProfile profile = profiles.findById(studentId).orElse(null);
		String name = profile == null || profile.getFullName() == null ? "" : profile.getFullName();
		return new Receipt(payment, name, standing.paid(), standing.due());
	}

	private static LmsPaymentView view(ResultSet rs) throws SQLException {
		Timestamp voided = rs.getTimestamp("voided_at");
		return new LmsPaymentView(rs.getObject("id", UUID.class), rs.getObject("enrolment_id", UUID.class),
				rs.getObject("course_id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getBigDecimal("amount"), rs.getString("method"), rs.getString("reference"),
				rs.getObject("paid_on", LocalDate.class), rs.getString("receipt_no"), rs.getString("recorded_by_name"),
				rs.getString("recorded_by_role"),
				rs.getString("review_status"), voided == null ? null : voided.toInstant(), rs.getString("void_reason"),
				rs.getBoolean("refund"));
	}

	private static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/**
	 * A receipt's data. {@code paidToDate} is what the enrolment has paid in all (not voided, refunds taken off); {@code stillDue} is
	 * what it still owes.
	 */
	public record Receipt(LmsPaymentView payment, String studentName, BigDecimal paidToDate, BigDecimal stillDue) {
	}

	/** A payment on the staff list (types.ts {@code LmsPayment} plus {@code student}). */
	public record StaffPayment(UUID id, UUID enrolmentId, UUID courseId, String courseTitleEn, String courseTitleBn,
			BigDecimal amount, String method, String reference, LocalDate paidOn, String receiptNo, String recordedBy,
			String recordedByRole, String reviewStatus, Instant voidedAt, String voidReason, boolean refund, LmsStaffEnrolments.StudentRef student) {
	}

}
