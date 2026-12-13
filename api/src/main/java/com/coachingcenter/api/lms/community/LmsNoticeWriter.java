package com.coachingcenter.api.lms.community;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.exams.ExamMailQueue;
import com.coachingcenter.api.exams.StudentNoticeWriter;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.staffnotifications.StaffNotificationKind;
import com.coachingcenter.api.staffnotifications.StaffNotificationWriter;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * The course notices and mail (contracts section 7, plan section 12). This is the implementation of {@link LmsNotices} that the course
 * areas call; it is {@code @Primary}, so it replaces the do-nothing default.
 *
 * <p>
 * Student notices go to the inbox through {@link StudentNoticeWriter#course}, with the course (and the class) named by id. Mail goes
 * through {@link ExamMailQueue#enqueueCourseMail}, and only for a receipt, an installment due soon or overdue, and a lock. Staff
 * notifications go through {@link StaffNotificationWriter}. Every write joins the caller's transaction, and a repeat of the same event
 * adds nothing: each key names the student, the enrolment, the payment, the installment or the day.
 */
@Primary
@Component
public class LmsNoticeWriter implements LmsNotices {

	/** Money still owed on an enrolment: the agreed total less what is paid (payments not voided, refunds taken off). Used with alias e. */
	private static final String OWED = "greatest(e.agreed_total - coalesce((select sum(case when r.refund then -r.amount else r.amount end) "
			+ "from lms_payments r where r.enrolment_id = e.id and r.voided_at is null), 0), 0)";

	private static final String ENROLMENT_SQL = "select e.student_id, e.course_id, e.revoked_at is not null as revoked, " + OWED
			+ " as owed from lms_enrolments e where e.id = ?";

	/** One installment with what is still uncovered on it: the paid total is spent on the parts in order. */
	private static final String PART_SQL = """
			select e.student_id, e.course_id, e.revoked_at is not null as revoked, i.due_on, i.amount,
			  coalesce((select sum(x.amount) from lms_instalments x where x.enrolment_id = e.id and x.seq < i.seq), 0) as before_amount,
			  coalesce((select sum(case when r.refund then -r.amount else r.amount end) from lms_payments r
			    where r.enrolment_id = e.id and r.voided_at is null), 0) as paid
			from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id
			where i.enrolment_id = ? and i.seq = ?
			""";

	private static final String STUDENTS_SQL = "select e.student_id from lms_enrolments e where e.course_id = ? and e.revoked_at is null "
			+ "order by e.student_id";

	/** The course mail kinds (contracts section 7). The exams area prepares their text at send time. */
	private static final String MAIL_RECEIPT = "COURSE_RECEIPT";

	private static final String MAIL_DUE_SOON = "COURSE_INSTALMENT_DUE_SOON";

	private static final String MAIL_OVERDUE = "COURSE_INSTALMENT_OVERDUE";

	private static final String MAIL_LOCKED = "COURSE_LOCKED";

	private static final String STAFF_SQL ="select id from users where role = ? and status = 'ACTIVE' and deleted_at is null order by id";

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsCommunityGuard guard;

	private final StudentNoticeWriter students;

	private final ExamMailQueue mail;

	private final StaffNotificationWriter staff;

	private final Clock clock;

	public LmsNoticeWriter(JdbcTemplate jdbc, LmsDrafts drafts, LmsCommunityGuard guard, StudentNoticeWriter students,
			ExamMailQueue mail, StaffNotificationWriter staff, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.guard = guard;
		this.students = students;
		this.mail = mail;
		this.staff = staff;
		this.clock = clock;
	}

	@Override
	@Transactional
	public void enrolled(UUID enrolmentId) {
		Enrolment enrolment = enrolment(enrolmentId);
		if (enrolment != null) {
			students.course(StudentNoticeWriter.COURSE_ENROLLED, enrolmentId.toString(), enrolment.studentId(), enrolment.courseId(), null);
		}
	}

	@Override
	@Transactional
	public void paymentReceived(UUID paymentId) {
		List<Map<String, Object>> rows = jdbc.queryForList("""
				select e.student_id, e.course_id, p.voided_at is not null or p.refund as skip
				from lms_payments p join lms_enrolments e on e.id = p.enrolment_id where p.id = ?
				""", paymentId);
		if (rows.isEmpty() || Boolean.TRUE.equals(rows.get(0).get("skip"))) {
			return;
		}
		UUID studentId = (UUID) rows.get(0).get("student_id");
		UUID courseId = (UUID) rows.get(0).get("course_id");
		students.course(StudentNoticeWriter.COURSE_PAYMENT_RECEIVED, paymentId.toString(), studentId, courseId, null);
		mail.enqueueCourseMail(MAIL_RECEIPT, paymentId.toString(), studentId);
	}

	@Override
	@Transactional
	public void instalmentDueSoon(UUID enrolmentId, int seq) {
		Part part = payable(enrolmentId, seq);
		if (part == null) {
			return;
		}
		String key = keyOf(enrolmentId, seq, part.dueOn());
		students.course(StudentNoticeWriter.COURSE_INSTALMENT_DUE_SOON, key, part.studentId(), part.courseId(), null);
		mail.enqueueCourseMail(MAIL_DUE_SOON, key, part.studentId());
	}

	@Override
	@Transactional
	public void instalmentDueToday(UUID enrolmentId, int seq) {
		Part part = payable(enrolmentId, seq);
		if (part != null) {
			students.course(StudentNoticeWriter.COURSE_INSTALMENT_DUE_TODAY, keyOf(enrolmentId, seq, part.dueOn()), part.studentId(),
					part.courseId(), null);
		}
	}

	@Override
	@Transactional
	public void instalmentOverdue(UUID enrolmentId, int seq) {
		Part part = payable(enrolmentId, seq);
		if (part == null) {
			return;
		}
		String key = keyOf(enrolmentId, seq, part.dueOn());
		students.course(StudentNoticeWriter.COURSE_INSTALMENT_OVERDUE, key, part.studentId(), part.courseId(), null);
		mail.enqueueCourseMail(MAIL_OVERDUE, key, part.studentId());
	}

	@Override
	@Transactional
	public void locked(UUID enrolmentId) {
		Enrolment enrolment = enrolment(enrolmentId);
		if (enrolment == null || enrolment.revoked() || enrolment.owed().signum() <= 0) {
			return;
		}
		String key = enrolmentId + ":" + today();
		students.course(StudentNoticeWriter.COURSE_LOCKED, key, enrolment.studentId(), enrolment.courseId(), null);
		mail.enqueueCourseMail(MAIL_LOCKED, key, enrolment.studentId());
	}

	@Override
	@Transactional
	public void unlocked(UUID enrolmentId) {
		Enrolment enrolment = enrolment(enrolmentId);
		if (enrolment != null && !enrolment.revoked()) {
			students.course(StudentNoticeWriter.COURSE_UNLOCKED, enrolmentId + ":" + today(), enrolment.studentId(),
					enrolment.courseId(), null);
		}
	}

	@Override
	@Transactional
	public void accessEnding(UUID enrolmentId) {
		Enrolment enrolment = enrolment(enrolmentId);
		if (enrolment != null && !enrolment.revoked()) {
			students.course(StudentNoticeWriter.COURSE_ACCESS_ENDING, enrolmentId.toString(), enrolment.studentId(),
					enrolment.courseId(), null);
		}
	}

	/** New classes of a course, grouped: one notice a student gets per course per Dhaka day, linked to the first of them. */
	@Override
	@Transactional
	public void newItems(UUID courseId, List<UUID> itemIds) {
		if (itemIds == null || itemIds.isEmpty()) {
			return;
		}
		String day = today().toString();
		for (UUID studentId : liveStudents(courseId)) {
			students.course(StudentNoticeWriter.COURSE_NEW_ITEM, courseId + ":" + studentId + ":" + day, studentId, courseId,
					itemIds.get(0));
		}
	}

	/** A question is new: the admins and the course's linked instructors are told, once each. */
	@Override
	@Transactional
	public void questionAsked(UUID questionId) {
		List<Map<String, Object>> rows = jdbc.queryForList("""
				select q.course_id, q.item_id, c.title_en, c.title_bn from lms_questions q
				join lms_courses c on c.id = q.course_id where q.id = ?
				""", questionId);
		if (rows.isEmpty()) {
			return;
		}
		Map<String, Object> row = rows.get(0);
		UUID courseId = (UUID) row.get("course_id");
		UUID itemId = (UUID) row.get("item_id");
		String itemEn = drafts.findLiveItem(itemId).map(found -> found.item().titleEn()).orElse("");
		String itemBn = drafts.findLiveItem(itemId).map(found -> found.item().titleBn()).orElse("");
		Map<String, Object> payload = coursePayload((String) row.get("title_en"), (String) row.get("title_bn"), itemEn, itemBn);
		Set<UUID> recipients = new LinkedHashSet<>(jdbc.queryForList(STAFF_SQL, UUID.class, "MASTER_ADMIN"));
		recipients.addAll(jdbc.queryForList(STAFF_SQL, UUID.class, "SYSTEM_ADMIN"));
		recipients.addAll(guard.instructorUsers(courseId));
		for (UUID recipient : recipients) {
			staff.notify(recipient, StaffNotificationKind.COURSE_QUESTION, payload, "/staff/courses/" + courseId,
					"COURSE_QUESTION:" + recipient + ":" + questionId, StaffTasks.courseQuestion(questionId));
		}
	}

	/** An answer to a question: the student who asked is told once per question. */
	@Override
	@Transactional
	public void questionAnswered(UUID questionId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select student_id, course_id, item_id from lms_questions where id = ?",
				questionId);
		if (!rows.isEmpty()) {
			Map<String, Object> row = rows.get(0);
			students.course(StudentNoticeWriter.COURSE_QA_ANSWERED, questionId.toString(), (UUID) row.get("student_id"),
					(UUID) row.get("course_id"), (UUID) row.get("item_id"));
		}
	}

	/** An announcement: every enrolled student is told once. */
	@Override
	@Transactional
	public void announcement(UUID announcementId) {
		List<UUID> courses = jdbc.queryForList("select course_id from lms_announcements where id = ?", UUID.class, announcementId);
		if (courses.isEmpty()) {
			return;
		}
		for (UUID studentId : liveStudents(courses.get(0))) {
			students.course(StudentNoticeWriter.COURSE_ANNOUNCEMENT, announcementId + ":" + studentId, studentId, courses.get(0), null);
		}
	}

	/** A staff save waits for the Master Admin. Keyed by the revision's time, so each revision is told once. */
	@Override
	@Transactional
	public void courseChangesWaiting(UUID courseId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select staged_at, title_en, title_bn from lms_courses where id = ?", courseId);
		if (rows.isEmpty()) {
			return;
		}
		Timestamp stagedAt = (Timestamp) rows.get(0).get("staged_at");
		long revision = stagedAt == null ? 0 : stagedAt.getTime();
		Map<String, Object> payload = coursePayload((String) rows.get(0).get("title_en"), (String) rows.get(0).get("title_bn"), "", "");
		for (UUID master : jdbc.queryForList(STAFF_SQL, UUID.class, "MASTER_ADMIN")) {
			staff.notify(master, StaffNotificationKind.COURSE_CHANGES_WAITING, payload, "/staff/courses/" + courseId,
					"COURSE_CHANGES_WAITING:" + master + ":" + courseId + ":" + revision,
					StaffTasks.courseChanges(courseId));
		}
	}

	/** A System Admin's course payment waits for the Master Admin's review. */
	@Override
	@Transactional
	public void paymentToReview(UUID paymentId) {
		List<Map<String, Object>> rows = jdbc.queryForList("""
				select p.amount, e.student_id, e.course_id, c.title_en, c.title_bn,
				  coalesce((select sp.full_name from student_profiles sp where sp.user_id = e.student_id), '') as student_name,
				  coalesce((select ap.full_name from admin_profiles ap where ap.user_id = p.recorded_by), '') as recorder_name
				from lms_payments p join lms_enrolments e on e.id = p.enrolment_id join lms_courses c on c.id = e.course_id
				where p.id = ?
				""", paymentId);
		if (rows.isEmpty()) {
			return;
		}
		Map<String, Object> row = rows.get(0);
		UUID studentId = (UUID) row.get("student_id");
		UUID courseId = (UUID) row.get("course_id");
		Map<String, Object> payload = coursePayload((String) row.get("title_en"), (String) row.get("title_bn"), "", "");
		payload.put("studentName", StaffNotificationWriter.fitText((String) row.get("student_name")));
		// The bell's sentence is "{person} recorded ...": the staff member who took the money.
		payload.put("personName", StaffNotificationWriter.fitText((String) row.get("recorder_name")));
		payload.put("amount", (BigDecimal) row.get("amount"));
		for (UUID master : jdbc.queryForList(STAFF_SQL, UUID.class, "MASTER_ADMIN")) {
			staff.notify(master, StaffNotificationKind.COURSE_PAYMENT_TO_REVIEW, payload,
					"/staff/courses/" + courseId + "/students/" + studentId, "COURSE_PAYMENT_TO_REVIEW:" + master + ":" + paymentId,
					StaffTasks.coursePayment(paymentId));
		}
	}

	/** The new-class notices: the students of a course with a live enrolment (the insert skips any that is not active). */
	List<UUID> liveStudents(UUID courseId) {
		return jdbc.queryForList(STUDENTS_SQL, UUID.class, courseId);
	}

	/** An installment that is still owed on, when the enrolment is live: null when it is not, or nothing is uncovered on it. */
	private Part payable(UUID enrolmentId, int seq) {
		Part part = part(enrolmentId, seq).orElse(null);
		return part == null || part.revoked() || part.uncovered().signum() <= 0 ? null : part;
	}

	private Optional<Part> part(UUID enrolmentId, int seq) {
		List<Part> parts = jdbc.query(PART_SQL, (rs, number) -> {
			BigDecimal amount = rs.getBigDecimal("amount");
			BigDecimal before = rs.getBigDecimal("before_amount");
			BigDecimal paid = rs.getBigDecimal("paid");
			BigDecimal covered = paid.subtract(before).max(BigDecimal.ZERO).min(amount);
			return new Part(rs.getObject("student_id", UUID.class), rs.getObject("course_id", UUID.class),
					rs.getObject("due_on", LocalDate.class), amount.subtract(covered), rs.getBoolean("revoked"));
		}, enrolmentId, seq);
		return parts.isEmpty() ? Optional.empty() : Optional.of(parts.get(0));
	}

	private Enrolment enrolment(UUID enrolmentId) {
		List<Enrolment> rows = jdbc.query(ENROLMENT_SQL, (rs, number) -> new Enrolment(rs.getObject("student_id", UUID.class),
				rs.getObject("course_id", UUID.class), rs.getBoolean("revoked"), rs.getBigDecimal("owed")), enrolmentId);
		return rows.isEmpty() ? null : rows.get(0);
	}

	private LocalDate today() {
		return LmsStanding.dhakaToday(clock);
	}

	private static String keyOf(UUID enrolmentId, int seq, LocalDate dueOn) {
		return enrolmentId + ":" + seq + ":" + dueOn;
	}

	/** The payload of a course staff notification: the course's titles and, when there is one, the class's. */
	static Map<String, Object> coursePayload(String courseEn, String courseBn, String itemEn, String itemBn) {
		Map<String, Object> values = new LinkedHashMap<>();
		values.put("courseTitleEn", StaffNotificationWriter.fitText(courseEn));
		values.put("courseTitleBn", StaffNotificationWriter.fitText(courseBn));
		values.put("itemTitleEn", StaffNotificationWriter.fitText(itemEn));
		values.put("itemTitleBn", StaffNotificationWriter.fitText(itemBn));
		return values;
	}

	/** One installment as the mail and the notices need it: who it is for, its date and what is still uncovered on it. */
	private record Part(UUID studentId, UUID courseId, LocalDate dueOn, BigDecimal uncovered, boolean revoked) {
	}

	/** One enrolment: its student and course, whether it is revoked, and what it still owes. */
	private record Enrolment(UUID studentId, UUID courseId, boolean revoked, BigDecimal owed) {
	}

}
