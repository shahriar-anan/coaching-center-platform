package com.coachingcenter.api.exams;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;

/** What the nightly clean-up removes, and what it must leave: unread rows, open tasks and notices a job could write again. */
@SpringBootTest
@Import(CapturingEmailConfig.class)
class NoticeCleanupIT extends PostgresIntegrationTest {

	@Autowired
	private NoticeCleanupJob job;

	@Autowired
	private DataSource dataSource;

	private JdbcTemplate jdbc;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
	}

	@Test
	void onlyNoticesReadMoreThanSixMonthsAgoGoAndThoseAJobCouldRepeatStay() {
		UUID student = user("STUDENT");
		UUID old = notice(student, "RETAKE_DECLINED", null, daysAgo(200));
		UUID recent = notice(student, "RETAKE_DECLINED", null, daysAgo(100));
		UUID unread = notice(student, "RETAKE_DECLINED", null, null);
		UUID fee = notice(student, "OFFLINE_FEE_OVERDUE", null, daysAgo(200));
		UUID result = notice(student, "WRITTEN_RESULT", null, daysAgo(200));
		UUID openExam = notice(student, "EXAM_OPEN", exam(Instant.now().plus(30, ChronoUnit.DAYS)), daysAgo(200));
		UUID endedExam = notice(student, "EXAM_OPEN", exam(Instant.now().minus(210, ChronoUnit.DAYS)), daysAgo(200));

		job.run();

		assertThat(exists("student_notices", old)).isFalse();
		assertThat(exists("student_notices", endedExam)).isFalse();
		assertThat(exists("student_notices", recent)).isTrue();
		assertThat(exists("student_notices", unread)).isTrue();
		assertThat(exists("student_notices", fee)).isTrue();
		assertThat(exists("student_notices", result)).isTrue();
		assertThat(exists("student_notices", openExam)).isTrue();
	}

	@Test
	void finishedTasksGoAfterThreeMonthsAndOpenTasksStay() {
		UUID staff = user("SYSTEM_ADMIN");
		UUID doneOld = staffRow(staff, "t:1", daysAgo(100), daysAgo(100));
		UUID doneRecent = staffRow(staff, "t:2", daysAgo(60), daysAgo(60));
		UUID open = staffRow(staff, "t:3", daysAgo(400), null);
		UUID readOld = staffRow(staff, null, daysAgo(200), null);
		UUID readRecent = staffRow(staff, null, daysAgo(100), null);
		UUID unread = staffRow(staff, null, null, null);

		job.run();

		assertThat(exists("staff_notifications", doneOld)).isFalse();
		assertThat(exists("staff_notifications", readOld)).isFalse();
		assertThat(exists("staff_notifications", doneRecent)).isTrue();
		assertThat(exists("staff_notifications", open)).isTrue();
		assertThat(exists("staff_notifications", readRecent)).isTrue();
		assertThat(exists("staff_notifications", unread)).isTrue();
	}

	private static Timestamp daysAgo(int days) {
		return Timestamp.from(Instant.now().minus(days, ChronoUnit.DAYS));
	}

	private boolean exists(String table, UUID id) {
		return jdbc.queryForObject("select count(*) from " + table + " where id = ?", Integer.class, id) == 1;
	}

	private UUID user(String role) {
		UUID id = UUID.randomUUID();
		String phone = "+8801" + ThreadLocalRandom.current().nextInt(100_000_000, 1_000_000_000);
		jdbc.update("""
				insert into users (id, phone, email, role, status, created_at, updated_at)
				values (?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, phone, "cleanup-" + id + "@example.com", role);
		return id;
	}

	private UUID notice(UUID user, String kind, UUID examId, Timestamp readAt) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into student_notices (id, user_id, kind, message_key, exam_id, created_at, read_at)
				values (?, ?, ?, ?, ?, ?, ?)
				""", id, user, kind, id.toString(), examId, daysAgo(400), readAt);
		return id;
	}

	private UUID staffRow(UUID user, String taskKey, Timestamp readAt, Timestamp doneAt) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into staff_notifications (id, recipient_id, kind, payload, link, created_at, task_key, read_at, done_at)
				values (?, ?, 'PAYMENT_RECORDED', cast('{}' as jsonb), '/staff/my-pay', ?, ?, ?, ?)
				""", id, user, daysAgo(400), taskKey, readAt, doneAt);
		return id;
	}

	/** A draft exam whose window ends at {@code endsAt}. */
	private UUID exam(Instant endsAt) {
		UUID categoryId = UUID.randomUUID();
		UUID moduleId = UUID.randomUUID();
		UUID examId = UUID.randomUUID();
		jdbc.update("""
				insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)
				values (?, 'Category', 'ক্যাটাগরি', 1, now(), now())
				""", categoryId);
		jdbc.update("""
				insert into live_exam_modules (
				    id, category_id, title_en, title_bn, description_en, description_bn, access_mode, status, finally_saved,
				    position, created_at, updated_at)
				values (?, ?, 'Module EN', 'মডিউল', 'd', 'd', 'MANUAL', 'DRAFT', true, 1, now(), now())
				""", moduleId, categoryId);
		jdbc.update("""
				insert into live_exams (
				    id, module_id, category_id, exam_type, title_en, title_bn, description_en, description_bn, rules_en, rules_bn,
				    paper_language, live_at, ends_at, duration_minutes, pass_percent, mode, status, finally_saved, created_at,
				    updated_at)
				values (?, ?, ?, 'MCQ', 'Exam', 'পরীক্ষা', 'd', 'd', 'r', 'r', 'BN', ?, ?, 40, 40, 'LIVE', 'DRAFT', true,
				    now(), now())
				""", examId, moduleId, categoryId, Timestamp.from(endsAt.minus(40, ChronoUnit.MINUTES)), Timestamp.from(endsAt));
		return examId;
	}

}
