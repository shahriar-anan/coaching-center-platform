package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsStanding;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The staff's view of enrolments (contracts section 3): a course's enrolments, and one enrolment with its instalments, payments and the
 * progress of each class. Progress comes from {@code lms_progress}: a class is watched by the seconds it has covered, and done when it is
 * marked or the watch reached the threshold (plan section 2, D15).
 */
@Service
public class LmsStaffEnrolments {

	private final JdbcTemplate jdbc;

	private final LmsEnrolmentReader enrolments;

	private final LmsDrafts drafts;

	private final LmsPaymentReader payments;

	private final ObjectMapper json;

	public LmsStaffEnrolments(JdbcTemplate jdbc, LmsEnrolmentReader enrolments, LmsDrafts drafts, LmsPaymentReader payments,
			ObjectMapper json) {
		this.jdbc = jdbc;
		this.enrolments = enrolments;
		this.drafts = drafts;
		this.payments = payments;
		this.json = json;
	}

	/** Every enrolment of the course, newest first, revoked ones included. */
	@Transactional(readOnly = true)
	public List<StaffRow> ofCourse(UUID courseId) {
		List<UUID> ids = jdbc.queryForList("select id from lms_enrolments where course_id = ? order by started_at desc", UUID.class,
				courseId);
		List<StaffRow> rows = new ArrayList<>();
		for (UUID id : ids) {
			LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(id).orElseThrow(LmsOrderQuote::notFound);
			rows.add(row(enrolment, enrolments.standingOf(enrolment), progress(enrolment).percent()));
		}
		return rows;
	}

	/**
	 * Every enrolment of one student across the courses, newest first, revoked ones included (G3, contracts 9.1). 404 for no such user;
	 * a user with no enrolments gets an empty list.
	 */
	@Transactional(readOnly = true)
	public List<StudentRow> ofStudent(UUID studentId) {
		StudentRef student = student(studentId);
		List<UUID> ids = jdbc.queryForList("select id from lms_enrolments where student_id = ? order by started_at desc", UUID.class,
				studentId);
		List<StudentRow> rows = new ArrayList<>();
		for (UUID id : ids) {
			LmsEnrolmentReader.Enrolment enrolment = enrolments.byId(id).orElseThrow(LmsOrderQuote::notFound);
			LmsStanding.Standing standing = enrolments.standingOf(enrolment);
			String titleEn = jdbc.queryForObject("select title_en from lms_courses where id = ?", String.class, enrolment.courseId());
			String titleBn = jdbc.queryForObject("select title_bn from lms_courses where id = ?", String.class, enrolment.courseId());
			rows.add(new StudentRow(enrolment.id(), student, enrolment.source(), enrolment.plan(), standing.status(), standing.paid(),
					standing.due(), standing.nextDue() == null ? null : standing.nextDue().dueOn(), progress(enrolment).percent(),
					enrolment.startedAt(), enrolment.accessEndsAt(), enrolment.courseId(), titleEn, titleBn));
		}
		return rows;
	}

	/** One enrolment, with its instalments, its payments (voided ones included) and the progress of each class. */
	@Transactional(readOnly = true)
	public Optional<StaffEnrolment> detail(UUID enrolmentId) {
		Optional<LmsEnrolmentReader.Enrolment> found = enrolments.byId(enrolmentId);
		if (found.isEmpty()) {
			return Optional.empty();
		}
		LmsEnrolmentReader.Enrolment enrolment = found.get();
		LmsStanding.Standing standing = enrolments.standingOf(enrolment);
		Progress progress = progress(enrolment);
		String titleEn = jdbc.queryForObject("select title_en from lms_courses where id = ?", String.class, enrolment.courseId());
		String titleBn = jdbc.queryForObject("select title_bn from lms_courses where id = ?", String.class, enrolment.courseId());
		return Optional.of(new StaffEnrolment(enrolment.id(), student(enrolment.studentId()), enrolment.source(), enrolment.plan(),
				standing.status(), standing.paid(), standing.due(),
				standing.nextDue() == null ? null : standing.nextDue().dueOn(), progress.percent(), enrolment.startedAt(),
				enrolment.accessEndsAt(), enrolment.courseId(), titleEn, titleBn, enrolment.agreedTotal(), standing.instalments(),
				payments.ofEnrolment(enrolment.id()), standing.locksOn(), progress.items()));
	}

	private StaffRow row(LmsEnrolmentReader.Enrolment enrolment, LmsStanding.Standing standing, int percent) {
		return new StaffRow(enrolment.id(), student(enrolment.studentId()), enrolment.source(), enrolment.plan(), standing.status(),
				standing.paid(), standing.due(), standing.nextDue() == null ? null : standing.nextDue().dueOn(), percent,
				enrolment.startedAt(), enrolment.accessEndsAt());
	}

	/** The share of the course's classes and materials the student has finished (exam items are not counted). */
	private Progress progress(LmsEnrolmentReader.Enrolment enrolment) {
		List<LmsItemDraft> learnable = drafts.liveItems(enrolment.courseId()).stream()
			.filter(item -> item.kind() != LmsItemKind.EXAM)
			.toList();
		List<ProgressItem> items = new ArrayList<>();
		int done = 0;
		for (LmsItemDraft item : learnable) {
			Watch watch = watch(enrolment.studentId(), item);
			if (watch.done()) {
				done++;
			}
			items.add(new ProgressItem(item.id(), item.titleEn(), item.titleBn(), item.kind(), watch.percent(), watch.done()));
		}
		int percent = learnable.isEmpty() ? 0 : Math.round((float) done / learnable.size() * 100);
		return new Progress(percent, items);
	}

	/** What the student has watched of one item: a class by the seconds covered, anything else only by being done. */
	private Watch watch(UUID studentId, LmsItemDraft item) {
		List<WatchRow> rows = jdbc.query("select seconds::text as seconds, done from lms_progress where student_id = ? and item_id = ?",
				(rs, rowNum) -> new WatchRow(rs.getString("seconds"), rs.getBoolean("done")), studentId, item.id());
		if (rows.isEmpty()) {
			return new Watch(0, false);
		}
		WatchRow row = rows.get(0);
		long length = item.durationMinutes() == null ? 0 : item.durationMinutes() * 60L;
		if (item.kind() == LmsItemKind.CLASS && length > 0) {
			long covered = covered(row.seconds());
			return new Watch((int) Math.min(100, Math.round((double) covered / length * 100)), row.done());
		}
		return new Watch(row.done() ? 100 : 0, row.done());
	}

	/** The seconds covered by the merged ranges {@code [[from, to], ...]} of a progress row. */
	private long covered(String ranges) {
		if (ranges == null || ranges.isBlank()) {
			return 0;
		}
		JsonNode nodes = json.readTree(ranges);
		long covered = 0;
		for (JsonNode range : nodes) {
			if (range.isArray() && range.size() == 2) {
				covered += Math.max(0, range.get(1).asLong() - range.get(0).asLong());
			}
		}
		return covered;
	}

	/** The student's name for staff: the profile's name, else the phone. */
	StudentRef student(UUID studentId) {
		List<StudentRef> rows = jdbc.query("""
				select u.id, u.phone, p.full_name
				from users u left join student_profiles p on p.user_id = u.id
				where u.id = ?
				""", (rs, rowNum) -> new StudentRef(rs.getObject("id", UUID.class), rs.getString("phone"),
						rs.getString("full_name")), studentId);
		if (rows.isEmpty()) {
			throw LmsOrderQuote.notFound();
		}
		StudentRef row = rows.get(0);
		String name = row.name() == null || row.name().isBlank() ? row.phone() : row.name();
		return new StudentRef(row.id(), row.phone(), name);
	}

	private record Watch(int percent, boolean done) {
	}

	private record WatchRow(String seconds, boolean done) {
	}

	private record Progress(int percent, List<ProgressItem> items) {
	}

	/** A student as the staff screens name them: the id, the phone, and the name (the phone when there is no name). */
	public record StudentRef(UUID id, String phone, String name) {
	}

	/** One enrolment in the course's list. */
	public record StaffRow(UUID id, StudentRef student, String source, String plan, LmsEnrolmentStatus status, BigDecimal paid,
			BigDecimal due, LocalDate nextDueOn, int progressPercent, Instant startedAt, Instant accessEndsAt) {
	}

	/** One of a student's enrolments, with the course it is for (types.ts {@code LmsStudentEnrolment}). */
	public record StudentRow(UUID id, StudentRef student, String source, String plan, LmsEnrolmentStatus status, BigDecimal paid,
			BigDecimal due, LocalDate nextDueOn, int progressPercent, Instant startedAt, Instant accessEndsAt, UUID courseId,
			String courseTitleEn, String courseTitleBn) {
	}

	/** One enrolment in full (types.ts {@code LmsStaffEnrolment}). */
	public record StaffEnrolment(UUID id, StudentRef student, String source, String plan, LmsEnrolmentStatus status,
			BigDecimal paid, BigDecimal due, LocalDate nextDueOn, int progressPercent, Instant startedAt, Instant accessEndsAt,
			UUID courseId, String courseTitleEn, String courseTitleBn, BigDecimal agreedTotal,
			List<LmsStanding.InstalmentView> instalments, List<LmsPaymentView> payments, LocalDate locksOn,
			List<ProgressItem> progress) {
	}

	/** The progress of one class or material of the course for the student. */
	public record ProgressItem(UUID itemId, String titleEn, String titleBn, LmsItemKind kind, int watchedPercent, boolean done) {
	}

}
