package com.coachingcenter.api.exams;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;

/** The 30-minute age limit (owner's rule, 3 Dec 2026) and the stop on a quota or login refusal. */
@SpringBootTest
@Import({ ExamMailIT.ClockConfig.class, ExamMailIT.MailConfig.class })
class ExamMailAgeIT extends PostgresIntegrationTest {

	private static final Instant START = Instant.parse("2026-10-20T04:00:00Z");

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private MutableClock clock;

	@Autowired
	private CapturingExamMailSender sender;

	@Autowired
	private ExamMailService examMail;

	@Autowired
	private LiveExamService exams;

	@Autowired
	private LiveExamRosterService roster;

	@BeforeEach
	void reset() {
		jdbc.update("update live_exams set status = 'DRAFT'");
		jdbc.update("delete from exam_outbound_mail");
		sender.clear();
		clock.set(START);
	}

	@Test
	void aMailQueuedNowIsSent() {
		Fixture fixture = publishedExam("Fresh", "নতুন");
		Student student = student();
		roster.mark(fixture.moduleId, student.id);
		clearQueue();
		UUID mailId = pendingExamTimeRow(student.id, fixture.examId, fixture.liveAt, clock.instant());

		examMail.scan();

		assertThat(mailStatus(mailId)).isEqualTo(ExamOutboundMail.SENT);
		assertThat(sender.sentTo(student.email)).hasSize(1);
	}

	@Test
	void aMailTwentyNineMinutesOldIsStillSent() {
		Fixture fixture = publishedExam("Edge in", "সীমার ভেতর");
		Student student = student();
		roster.mark(fixture.moduleId, student.id);
		clearQueue();
		UUID mailId = pendingExamTimeRow(student.id, fixture.examId, fixture.liveAt,
				clock.instant().minus(Duration.ofMinutes(29)));

		examMail.scan();

		assertThat(mailStatus(mailId)).isEqualTo(ExamOutboundMail.SENT);
		assertThat(sender.sentTo(student.email)).hasSize(1);
	}

	@Test
	void aMailThirtyOneMinutesOldIsSkippedAndNeverSent() {
		Fixture fixture = publishedExam("Edge out", "সীমার বাইরে");
		Student student = student();
		roster.mark(fixture.moduleId, student.id);
		clearQueue();
		UUID mailId = pendingExamTimeRow(student.id, fixture.examId, fixture.liveAt,
				clock.instant().minus(Duration.ofMinutes(31)));

		examMail.scan();

		assertThat(mailStatus(mailId)).isEqualTo(ExamOutboundMail.SKIPPED);
		assertThat(sender.sentCount()).isZero();
		assertThat(sender.attempts()).isZero();
	}

	@Test
	void aQuotaRefusalStopsTheRoundAndLeavesTheRestPending() {
		Fixture fixture = publishedExam("Quota", "কোটা");
		Student first = student();
		Student second = student();
		Student third = student();
		for (Student student : List.of(first, second, third)) {
			roster.mark(fixture.moduleId, student.id);
		}
		clearQueue();
		for (Student student : List.of(first, second, third)) {
			pendingExamTimeRow(student.id, fixture.examId, fixture.liveAt, clock.instant());
		}
		sender.refuseWith("452", "Daily quota exceeded");

		examMail.scan();

		assertThat(sender.attempts()).isEqualTo(1);
		assertThat(attemptsTotal()).isEqualTo(1);
		List<String> statuses = jdbc.queryForList("select status from exam_outbound_mail where kind = ?", String.class,
				ExamOutboundMail.EXAM_TIME);
		assertThat(statuses).containsOnly(ExamOutboundMail.PENDING);
		assertThat(jdbc.queryForObject("select count(*) from exam_outbound_mail where status = 'PENDING' and attempt_count = 0",
				Integer.class)).isEqualTo(2);
	}

	/** A pending exam-time row with an explicit created_at, as the queue would write it (same key shape as the old code). */
	private UUID pendingExamTimeRow(UUID studentId, UUID examId, Instant liveAt, Instant createdAt) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into exam_outbound_mail (id, kind, message_key, user_id, attempt_count, status, created_at, updated_at)
				values (?, 'EXAM_TIME', ?, ?, 0, 'PENDING', ?, ?)
				""", id, studentId + "/" + examId + "/" + liveAt, studentId, Timestamp.from(createdAt), Timestamp.from(createdAt));
		return id;
	}

	/** Mail queued by the setup (roster, publish) is not part of the test: the rows it makes are removed before the test's own. */
	private void clearQueue() {
		jdbc.update("delete from exam_outbound_mail");
		sender.clear();
	}

	private String mailStatus(UUID id) {
		return jdbc.queryForObject("select status from exam_outbound_mail where id = ?", String.class, id);
	}

	private int attemptsTotal() {
		Integer total = jdbc.queryForObject("select coalesce(sum(attempt_count), 0) from exam_outbound_mail", Integer.class);
		return total == null ? 0 : total;
	}

	/** A published exam with one question, live two hours after the clock. */
	private Fixture publishedExam(String titleEn, String titleBn) {
		UUID categoryId = UUID.randomUUID();
		UUID moduleId = UUID.randomUUID();
		UUID examId = UUID.randomUUID();
		Instant liveAt = START.plus(Duration.ofHours(2));
		jdbc.update("""
				insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)
				values (?, 'Category', 'ক্যাটাগরি', 1, now(), now())
				""", categoryId);
		jdbc.update("""
				insert into live_exam_modules (
				    id, category_id, title_en, title_bn, description_en, description_bn, access_mode, status, finally_saved,
				    position, created_at, updated_at)
				values (?, ?, 'Module EN', 'মডিউল', 'd', 'd', 'MANUAL', 'PUBLISHED', true, 1, now(), now())
				""", moduleId, categoryId);
		jdbc.update("""
				insert into live_exams (
				    id, module_id, category_id, exam_type, title_en, title_bn, description_en, description_bn, rules_en, rules_bn,
				    paper_language, live_at, ends_at, duration_minutes, pass_percent, mode, status, finally_saved, created_at,
				    updated_at)
				values (?, ?, ?, 'MCQ', ?, ?, 'd', 'd', 'r', 'r', 'BN', CAST(? AS timestamptz),
				    CAST(? AS timestamptz) + make_interval(mins => 40), 40, 40, 'LIVE', 'DRAFT', true, now(), now())
				""", examId, moduleId, categoryId, titleEn, titleBn, Timestamp.from(liveAt), Timestamp.from(liveAt));
		jdbc.update("insert into live_exam_package_exams (id, module_id, exam_id, position, added_at)"
				+ " values (?, ?, ?, 0, now())", UUID.randomUUID(), moduleId, examId);
		jdbc.update("""
				insert into live_exam_questions (id, exam_id, stem, marks, position, created_at, updated_at)
				values (?, ?, 'stem', 1, 1, now(), now())
				""", UUID.randomUUID(), examId);
		exams.publish(examId);
		return new Fixture(moduleId, examId, liveAt);
	}

	private Student student() {
		String phone = "+8801" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
		UUID id = UUID.randomUUID();
		String email = "exam-age-" + id + "@example.com";
		jdbc.update("""
				insert into users (id, phone, email, email_verified_at, role, status, created_at, updated_at)
				values (?, ?, ?, now(), 'STUDENT', 'ACTIVE', now(), now())
				""", id, phone, email);
		return new Student(id, email);
	}

	private record Fixture(UUID moduleId, UUID examId, Instant liveAt) {
	}

	private record Student(UUID id, String email) {
	}

}
