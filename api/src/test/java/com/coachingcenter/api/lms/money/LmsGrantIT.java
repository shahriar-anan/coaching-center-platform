package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * Grants by the Master Admin (contracts section 3): free, a total paid at once, or a plan of parts, for one student or for every active
 * admission of an offline batch; a student who holds the course is skipped. Rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsGrantIT.ClockConfig.class)
class LmsGrantIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	@Autowired
	private LmsGrantService grants;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID master;

	private UUID course;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		master = LmsTestData.user(jdbc, "MASTER_ADMIN");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		LmsCourseDraft draft = new LmsCourseDraft("Crime", "অপরাধ", "", "", "", "", category, null, new BigDecimal("5400"), null,
				null, false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), List.of(), null, List.of(), null, null, null);
		course = LmsTestData.course(jdbc, master, draft, "PUBLISHED");
	}

	@Test
	void aFreeGrantMakesAFreeEnrolmentWithNoEnd() {
		UUID student = LmsTestData.user(jdbc, "STUDENT");

		LmsGrantService.Result result = grants.grant(course, new LmsGrantService.Target(student, null, master),
				new LmsGrantService.Money(true, null, null));

		assertThat(result).isEqualTo(new LmsGrantService.Result(1, 0));
		assertThat(jdbc.queryForObject("select plan || '/' || source from lms_enrolments where course_id = ? and student_id = ?",
				String.class, course, student)).isEqualTo("FREE/MANUAL");
		assertThat(jdbc.queryForObject("select access_ends_at is null from lms_enrolments where course_id = ?", Boolean.class, course))
			.isTrue();
	}

	@Test
	void aPriceAtOnceIsOnePartDueToday() {
		UUID student = LmsTestData.user(jdbc, "STUDENT");

		grants.grant(course, new LmsGrantService.Target(student, null, master),
				new LmsGrantService.Money(false, new BigDecimal("5400"), null));

		assertThat(jdbc.queryForObject("select plan from lms_enrolments where course_id = ?", String.class, course)).isEqualTo("FULL");
		assertThat(jdbc.queryForObject("select due_on from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id "
				+ "where e.course_id = ?", LocalDate.class, course)).isEqualTo(LocalDate.of(2026, 11, 20));
	}

	@Test
	void aPlanOfPartsIsACustomEnrolment() {
		UUID student = LmsTestData.user(jdbc, "STUDENT");

		grants.grant(course, new LmsGrantService.Target(student, null, master), new LmsGrantService.Money(false, null, List.of(
				new LmsGrantService.Money.Part(new BigDecimal("2000"), LocalDate.of(2026, 12, 20)),
				new LmsGrantService.Money.Part(new BigDecimal("3400"), LocalDate.of(2027, 1, 20)))));

		assertThat(jdbc.queryForObject("select plan from lms_enrolments where course_id = ?", String.class, course)).isEqualTo("CUSTOM");
		assertThat(jdbc.queryForObject("select count(*) from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id "
				+ "where e.course_id = ?", Integer.class, course)).isEqualTo(2);
		assertThat(jdbc.queryForObject("select agreed_total from lms_enrolments where course_id = ?", BigDecimal.class, course))
			.isEqualByComparingTo("5400");
	}

	@Test
	void aStudentWhoHoldsTheCourseIsSkipped() {
		UUID student = LmsTestData.user(jdbc, "STUDENT");
		grants.grant(course, new LmsGrantService.Target(student, null, master), new LmsGrantService.Money(true, null, null));

		LmsGrantService.Result again = grants.grant(course, new LmsGrantService.Target(student, null, master),
				new LmsGrantService.Money(true, null, null));

		assertThat(again).isEqualTo(new LmsGrantService.Result(0, 1));
	}

	@Test
	void aDraftCourseCannotBeGranted() {
		UUID draft = LmsTestData.course(jdbc, master, LmsTestData.draft("Draft", new BigDecimal("100"), 3, null, List.of()), "DRAFT");

		assertThatThrownBy(() -> grants.grant(draft, new LmsGrantService.Target(LmsTestData.user(jdbc, "STUDENT"), null, master),
				new LmsGrantService.Money(true, null, null)))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).getMessage()).isEqualTo("courses.errors.grantDraft"));
	}

	@Test
	void aBatchGrantsEveryActiveAdmissionAndNoOther() {
		UUID batch = batch();
		UUID first = LmsTestData.user(jdbc, "STUDENT");
		UUID second = LmsTestData.user(jdbc, "STUDENT");
		UUID waiting = LmsTestData.user(jdbc, "STUDENT");
		admission(first, batch, "ONBOARDED");
		admission(second, batch, "ONBOARDED");
		admission(waiting, batch, "SUBMITTED");

		LmsGrantService.Result result = grants.grant(course, new LmsGrantService.Target(null, batch, master),
				new LmsGrantService.Money(true, null, null));

		assertThat(result).isEqualTo(new LmsGrantService.Result(2, 0));
		assertThat(jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ? and source = 'BATCH' and batch_id = ?",
				Integer.class, course, batch)).isEqualTo(2);
	}

	private UUID batch() {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into offline_batches (id, name_en, name_bn, ends_on, default_monthly_fee, course_fee, default_installments,
				  status, created_by, created_at, updated_at)
				values (?, 'Batch', 'ব্যাচ', ?, 500, 2500, 5, 'ACTIVE', ?, now(), now())
				""", id, java.sql.Date.valueOf("2027-03-31"), master);
		return id;
	}

	private void admission(UUID student, UUID batch, String status) {
		jdbc.update("""
				insert into offline_admissions (id, student_id, status, created_by, created_at, submit_count, submitted_at,
				  full_name, father_name, mother_name, date_of_birth, email, gender, university, semester_batch, nid, mobile,
				  emergency_mobile, hall_mess, thana, district, present_address, permanent_address, batch_id)
				values (?, ?, ?, ?, ?, 1, ?, 'Batch Student', 'Father', 'Mother', '2004-05-10', ?, 'MALE', 'Dhaka University',
				  '2024-25', '1234567890123', ?, '01912345678', 'Hall', 'Dhanmondi', 'Dhaka', 'House 1, Road 2, Dhaka',
				  'Village, Thana, District', ?)
				""", UUID.randomUUID(), student, status, master, Timestamp.from(NOW), Timestamp.from(NOW),
				"batch-" + student + "@lms-test.example.com", "017" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000)),
				batch);
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(NOW);
		}

	}

}
