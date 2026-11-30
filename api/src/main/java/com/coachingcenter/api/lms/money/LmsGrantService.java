package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * A grant by the Master Admin (contracts section 3, plan section 7): access to a course for one student, or for every active admission of
 * an offline batch, free or at a price (a plan of parts, or one payment). A student who holds the course already is skipped.
 */
@Service
public class LmsGrantService {

	static final String ACTION_GRANT = "LMS_GRANT";

	static final String ENTITY_COURSE = "LMS_COURSE";

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final LmsAfterCommit afterCommit;

	private final AuditRecorder audit;

	private final Clock clock;

	public LmsGrantService(JdbcTemplate jdbc, LmsDrafts drafts, LmsEnrolmentReader enrolments, LmsExamGrants examGrants,
			LmsNotices notices, LmsAfterCommit afterCommit, AuditRecorder audit, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.examGrants = examGrants;
		this.notices = notices;
		this.afterCommit = afterCommit;
		this.audit = audit;
		this.clock = clock;
	}

	/** Grants the course to the target. Returns how many enrolments were made and how many students already held it. */
	@Transactional
	public Result grant(UUID courseId, Target target, Money money) {
		String status = courseStatus(courseId);
		if ("DRAFT".equals(status)) {
			throw LmsErrors.refuse("grantDraft");
		}
		LmsCourseDraft live = drafts.liveCourse(courseId);
		List<UUID> students = target.students(jdbc);
		LocalDate today = LmsStanding.dhakaToday(clock);
		Instant now = clock.instant();
		int created = 0;
		int skipped = 0;
		for (UUID studentId : students) {
			if (enrolments.liveOf(studentId, courseId).isPresent()) {
				skipped++;
				continue;
			}
			UUID enrolmentId = insert(courseId, studentId, live, target, money, today, now);
			examGrants.grantForEnrolment(enrolmentId);
			examGrants.sync(enrolmentId);
			afterCommit.run(() -> notices.enrolled(enrolmentId));
			created++;
		}
		audit.record(ACTION_GRANT, ENTITY_COURSE, courseId);
		return new Result(created, skipped);
	}

	private UUID insert(UUID courseId, UUID studentId, LmsCourseDraft live, Target target, Money money, LocalDate today,
			Instant now) {
		List<LmsStanding.Part> parts = new ArrayList<>();
		String plan;
		if (money.free()) {
			plan = "FREE";
		}
		else if (money.parts() != null && !money.parts().isEmpty()) {
			plan = "CUSTOM";
			int seq = 1;
			for (Money.Part part : money.parts()) {
				parts.add(new LmsStanding.Part(seq++, part.amount().setScale(2, RoundingMode.HALF_UP), part.dueOn()));
			}
		}
		else {
			if (money.total() == null || money.total().signum() <= 0) {
				throw LmsErrors.refuse("amount");
			}
			plan = "FULL";
			parts.add(new LmsStanding.Part(1, money.total().setScale(2, RoundingMode.HALF_UP), today));
		}
		if (!money.free() && parts.stream().anyMatch(part -> part.amount().signum() <= 0)) {
			throw LmsErrors.refuse("partAmount");
		}
		BigDecimal agreed = parts.stream().map(LmsStanding.Part::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
		LmsAccessRule rule = live.access();
		LocalDate end = LmsStanding.accessEndDay(rule, today);
		BigDecimal listPrice = live.price() == null ? BigDecimal.ZERO : live.price().setScale(2, RoundingMode.HALF_UP);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_enrolments (id, course_id, student_id, source, plan, list_price, agreed_total, started_at,
				    access_ends_at, batch_id, created_by)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, courseId, studentId, target.source(), plan, listPrice, agreed, Timestamp.from(now),
				end == null ? null : Timestamp.from(LmsStanding.endOfDhakaDay(end)), target.batchId(), target.actorId());
		for (LmsStanding.Part part : parts) {
			jdbc.update("insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, ?, ?, ?)",
					UUID.randomUUID(), id, part.seq(), part.amount(), part.dueOn());
		}
		return id;
	}

	private String courseStatus(UUID courseId) {
		List<String> rows = jdbc.query("select status from lms_courses where id = ?", (rs, rowNum) -> rs.getString(1), courseId);
		if (rows.isEmpty()) {
			throw LmsOrderQuote.notFound();
		}
		return rows.get(0);
	}

	/**
	 * Who gets the grant: one student, or every student with an active (onboarded) admission to the offline batch. {@code actorId} is
	 * the Master Admin who made the grant, kept as the enrolment's creator.
	 */
	public record Target(UUID studentId, UUID batchId, UUID actorId) {

		String source() {
			return batchId == null ? "MANUAL" : "BATCH";
		}

		List<UUID> students(JdbcTemplate jdbc) {
			if (batchId == null) {
				return List.of(studentId);
			}
			return jdbc.query("""
					select distinct student_id from offline_admissions
					where batch_id = ? and status = 'ONBOARDED' and student_id is not null
					""", (rs, rowNum) -> rs.getObject(1, UUID.class), batchId);
		}

	}

	/**
	 * The money of the grant: free ({@code free} true), a total paid at once ({@code total}), or a plan of parts (each with its due day).
	 */
	public record Money(boolean free, BigDecimal total, List<Part> parts) {

		public record Part(BigDecimal amount, LocalDate dueOn) {
		}

	}

	/** How many enrolments the grant made, and how many students already held the course. */
	public record Result(int created, int skipped) {
	}

}
