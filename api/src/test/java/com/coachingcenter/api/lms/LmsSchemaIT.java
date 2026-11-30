package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.PostgresIntegrationTest;

/** The V108 foundation schema: every table exists, the old tables stay, and the checks and unique indexes hold (plan section 5). */
@SpringBootTest
class LmsSchemaIT extends PostgresIntegrationTest {

	private static final List<String> NEW_TABLES = List.of("lms_categories", "lms_instructors", "lms_files", "lms_courses",
			"lms_change_log", "lms_items", "lms_enrolments", "lms_instalments", "lms_orders", "lms_payments", "lms_progress",
			"lms_questions", "lms_answers", "lms_reviews", "lms_favourites", "lms_announcements");

	@Autowired
	private DataSource dataSource;

	private JdbcTemplate jdbc() {
		return new JdbcTemplate(dataSource);
	}

	@Test
	void everyLmsTableExists() {
		for (String table : NEW_TABLES) {
			Integer count = jdbc().queryForObject(
					"select count(*) from information_schema.tables where table_schema = current_schema() and table_name = ?",
					Integer.class, table);
			assertThat(count).as(table).isEqualTo(1);
		}
	}

	@Test
	void theOldCourseTablesStayInTheDatabase() {
		for (String table : List.of("courses", "course_instructors", "course_routine_slots", "enrollments", "materials",
				"lecture_progress", "content_nodes", "course_categories")) {
			Integer count = jdbc().queryForObject(
					"select count(*) from information_schema.tables where table_schema = current_schema() and table_name = ?",
					Integer.class, table);
			assertThat(count).as(table).isEqualTo(1);
		}
	}

	@Test
	void theDraftsAreJsonb() {
		assertThat(columnType("lms_courses", "live_draft")).isEqualTo("jsonb");
		assertThat(columnType("lms_courses", "staged_draft")).isEqualTo("jsonb");
		assertThat(columnType("lms_progress", "seconds")).isEqualTo("jsonb");
		assertThat(columnType("lms_change_log", "changes")).isEqualTo("jsonb");
	}

	@Test
	void theCheckConstraintsOfExistingTablesKeepTheirOldKindsAndGainTheCourseOnes() {
		String grants = constraintDefinition("live_exam_grants_source_check");
		assertThat(grants).contains("'ORDER'", "'MANUAL'", "'BUNDLE'", "'OFFLINE'", "'COURSE'");

		String notices = constraintDefinition("student_notices_kind_check");
		assertThat(notices).contains("'EXAM_REMINDER'", "'OFFLINE_FEE_OVERDUE'", "'ADMISSION_BATCH_ADDED'",
				"'OFFLINE_RESULT_UPDATED'", "'COURSE_ENROLLED'", "'COURSE_INSTALMENT_OVERDUE'", "'COURSE_ANNOUNCEMENT'");

		String mail = constraintDefinition("exam_outbound_mail_kind_check");
		assertThat(mail).contains("'PAYMENT_RECEIPT'", "'OFFLINE_FEE_OVERDUE'", "'COURSE_RECEIPT'", "'COURSE_LOCKED'");

		String edits = constraintDefinition("payment_edits_kind_check");
		assertThat(edits).contains("'FEE'", "'CLASS'", "'DIRECT'", "'OTHER'", "'COURSE'");
	}

	@Test
	void liveExamGrantsCanPointAtAnEnrolment() {
		assertThat(columns("live_exam_grants")).contains("lms_enrolment_id", "access_ends_at");
	}

	@Test
	void oneLiveEnrolmentPerStudentAndCourse() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID course = course(master);
		UUID first = enrolment(course, student, master, null);
		assertThatThrownBy(() -> enrolment(course, student, master, null)).isInstanceOf(DataAccessException.class);

		jdbc().update("update lms_enrolments set revoked_at = now(), revoked_by = ? where id = ?", master, first);
		UUID second = enrolment(course, student, master, null);
		assertThat(second).isNotNull();
	}

	@Test
	void oneOpenOrderPerStudentAndCourse() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID course = course(master);
		order(course, student, "INITIATED");
		assertThatThrownBy(() -> order(course, student, "INITIATED")).isInstanceOf(DataAccessException.class);
		order(course, student, "FAILED");
		order(course, student, "SUCCEEDED");
	}

	@Test
	void instalmentSequenceAndAmountAreChecked() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID enrolment = enrolment(course(master), student, master, null);
		jdbc().update("insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, 1, 500, ?)",
				UUID.randomUUID(), enrolment, LocalDate.of(2027, 1, 1));
		assertThatThrownBy(() -> jdbc().update(
				"insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, 1, 500, ?)",
				UUID.randomUUID(), enrolment, LocalDate.of(2027, 2, 1))).isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc().update(
				"insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, 25, 500, ?)",
				UUID.randomUUID(), enrolment, LocalDate.of(2027, 2, 1))).isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc().update(
				"insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, 2, 0, ?)",
				UUID.randomUUID(), enrolment, LocalDate.of(2027, 2, 1))).isInstanceOf(DataAccessException.class);
	}

	@Test
	void paymentAmountMethodAndReviewStatusAreChecked() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID enrolment = enrolment(course(master), student, master, null);
		payment(enrolment, new BigDecimal("100.00"), "CASH", master, "RCP-" + UUID.randomUUID());
		assertThatThrownBy(() -> payment(enrolment, BigDecimal.ZERO, "CASH", master, "RCP-" + UUID.randomUUID()))
			.isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> payment(enrolment, new BigDecimal("10"), "PAYPAL", master, "RCP-" + UUID.randomUUID()))
			.isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc().update("""
				insert into lms_payments (id, enrolment_id, amount, method, paid_on, receipt_no, review_status)
				values (?, ?, 10, 'CASH', ?, ?, 'MAYBE')
				""", UUID.randomUUID(), enrolment, LocalDate.of(2027, 1, 1), "RCP-" + UUID.randomUUID()))
			.isInstanceOf(DataAccessException.class);
	}

	@Test
	void receiptNumbersAreUnique() {
		UUID master = user("MASTER_ADMIN");
		UUID enrolment = enrolment(course(master), user("STUDENT"), master, null);
		String receipt = "RCP-" + UUID.randomUUID();
		payment(enrolment, new BigDecimal("10"), "CASH", master, receipt);
		assertThatThrownBy(() -> payment(enrolment, new BigDecimal("10"), "CASH", master, receipt))
			.isInstanceOf(DataAccessException.class);
	}

	@Test
	void reviewRatingRangeAndOneReviewPerStudent() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID course = course(master);
		jdbc().update("insert into lms_reviews (id, course_id, student_id, rating) values (?, ?, ?, 5)", UUID.randomUUID(),
				course, student);
		assertThatThrownBy(() -> jdbc().update("insert into lms_reviews (id, course_id, student_id, rating) values (?, ?, ?, 5)",
				UUID.randomUUID(), course, student)).isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc().update("insert into lms_reviews (id, course_id, student_id, rating) values (?, ?, ?, 6)",
				UUID.randomUUID(), course, user("STUDENT")))
			.isInstanceOf(DataAccessException.class);
	}

	@Test
	void questionBodyIsAtMostAThousandCharacters() {
		UUID master = user("MASTER_ADMIN");
		UUID student = user("STUDENT");
		UUID course = course(master);
		UUID item = item(course);
		jdbc().update("insert into lms_questions (id, course_id, item_id, student_id, body) values (?, ?, ?, ?, ?)",
				UUID.randomUUID(), course, item, student, "a".repeat(1000));
		assertThatThrownBy(() -> jdbc().update(
				"insert into lms_questions (id, course_id, item_id, student_id, body) values (?, ?, ?, ?, ?)",
				UUID.randomUUID(), course, item, student, "a".repeat(1001))).isInstanceOf(DataAccessException.class);
	}

	@Test
	void itemKindAndCourseStatusAreChecked() {
		UUID master = user("MASTER_ADMIN");
		UUID course = course(master);
		assertThatThrownBy(() -> jdbc().update(
				"insert into lms_items (id, course_id, section_id, kind) values (?, ?, ?, 'QUIZ')", UUID.randomUUID(), course,
				UUID.randomUUID())).isInstanceOf(DataAccessException.class);
		assertThatThrownBy(() -> jdbc().update(
				"update lms_courses set status = 'OPEN' where id = ?", course)).isInstanceOf(DataAccessException.class);
	}

	private String constraintDefinition(String name) {
		return jdbc().queryForObject("select pg_get_constraintdef(oid) from pg_constraint where conname = ?", String.class, name);
	}

	private String columnType(String table, String column) {
		return jdbc().queryForObject(
				"select data_type from information_schema.columns where table_schema = current_schema() and table_name = ? and column_name = ?",
				String.class, table, column);
	}

	private List<String> columns(String table) {
		return jdbc().queryForList(
				"select column_name from information_schema.columns where table_schema = current_schema() and table_name = ?",
				String.class, table);
	}

	private UUID user(String role) {
		UUID id = UUID.randomUUID();
		jdbc().update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, 'x', ?, 'ACTIVE', now(), now())
				""", id, "+88017" + (10000000 + Math.abs(id.getMostSignificantBits() % 89999999)), id + "@lms.example.com", role);
		return id;
	}

	private UUID course(UUID createdBy) {
		UUID id = UUID.randomUUID();
		jdbc().update("""
				INSERT INTO lms_courses (id, status, live_draft, title_en, title_bn, created_by)
				VALUES (?, 'DRAFT', '{}'::jsonb, 'Course', 'কোর্স', ?)
				""", id, createdBy);
		return id;
	}

	private UUID item(UUID course) {
		UUID id = UUID.randomUUID();
		jdbc().update("insert into lms_items (id, course_id, section_id, kind) values (?, ?, ?, 'CLASS')", id, course,
				UUID.randomUUID());
		return id;
	}

	private UUID enrolment(UUID course, UUID student, UUID createdBy, UUID batch) {
		UUID id = UUID.randomUUID();
		jdbc().update("""
				INSERT INTO lms_enrolments (id, course_id, student_id, source, plan, list_price, agreed_total, started_at,
				    batch_id, created_by)
				VALUES (?, ?, ?, 'ORDER', 'FULL', 1000, 1000, now(), ?, ?)
				""", id, course, student, batch, createdBy);
		return id;
	}

	private void order(UUID course, UUID student, String status) {
		jdbc().update("""
				INSERT INTO lms_orders (id, student_id, course_id, purpose, amount, list_price, tran_id, status)
				VALUES (?, ?, ?, 'FULL', 1000, 1000, ?, ?)
				""", UUID.randomUUID(), student, course, "TRAN-" + UUID.randomUUID(), status);
	}

	private void payment(UUID enrolment, BigDecimal amount, String method, UUID recordedBy, String receipt) {
		jdbc().update("""
				INSERT INTO lms_payments (id, enrolment_id, amount, method, paid_on, receipt_no, recorded_by, recorded_by_role)
				VALUES (?, ?, ?, ?, ?, ?, ?, 'MASTER_ADMIN')
				""", UUID.randomUUID(), enrolment, amount, method, LocalDate.of(2027, 1, 1), receipt, recordedBy);
	}

}
