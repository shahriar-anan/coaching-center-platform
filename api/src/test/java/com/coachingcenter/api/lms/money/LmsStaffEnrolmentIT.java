package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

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
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * The staff's enrolment list and page (contracts section 3): the list with revoked enrolments, the page with instalments, payments and the
 * progress of each class (watched by seconds, done when marked). Rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsStaffEnrolmentIT.ClockConfig.class)
class LmsStaffEnrolmentIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final BigDecimal PART = new BigDecimal("5400");

	@Autowired
	private LmsStaffEnrolments staff;

	@Autowired
	private LmsOfficeService office;

	@Autowired
	private LmsDrafts drafts;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID master;

	private UUID course;

	private UUID classItem;

	private UUID student;

	private UUID enrolment;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		master = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		LmsItemDraft item = LmsTestData.classItem(false);
		classItem = item.id();
		var draft = LmsTestData.draft("Contract", PART, 3, category, List.of(item));
		course = LmsTestData.course(jdbc, master, draft, "PUBLISHED");
		LmsTestData.indexItems(jdbc, course, draft);
		enrolment = LmsTestData.enrolment(jdbc, course, student, master, PART, List.of(new LmsTestData.Part(PART, LocalDate.of(2026, 12, 20))));
	}

	@Test
	void theCourseListShowsEveryEnrolmentIncludingRevoked() {
		UUID other = LmsTestData.user(jdbc, "STUDENT");
		LmsTestData.enrolment(jdbc, course, other, master, PART, List.of(new LmsTestData.Part(PART, LocalDate.of(2026, 12, 20))));
		jdbc.update("update lms_enrolments set revoked_at = now(), revoke_reason = 'test' where student_id = ?", other);

		List<LmsStaffEnrolments.StaffRow> rows = staff.ofCourse(course);

		assertThat(rows).hasSize(2);
		assertThat(rows).anySatisfy(row -> {
			assertThat(row.status()).isEqualTo(LmsEnrolmentStatus.REVOKED);
		});
	}

	@Test
	void theDetailShowsInstalmentsPaymentsAndTheLockDay() {
		office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("1000"), "CASH", "ref-1", LocalDate.of(2026, 11, 20), null));

		LmsStaffEnrolments.StaffEnrolment detail = staff.detail(enrolment).orElseThrow();

		assertThat(detail.paid()).isEqualByComparingTo("1000");
		assertThat(detail.due()).isEqualByComparingTo("4400");
		assertThat(detail.instalments()).hasSize(1);
		assertThat(detail.instalments().get(0).state().name()).isEqualTo("PART_PAID");
		assertThat(detail.payments()).hasSize(1);
		assertThat(detail.locksOn()).isEqualTo(LocalDate.of(2026, 12, 24));
		assertThat(detail.student().name()).isEqualTo(detail.student().phone());
	}

	@Test
	void aClassIsProgressByTheSecondsWatched() {
		insertProgress(student, classItem, "[[0,900]]", false);

		LmsStaffEnrolments.StaffEnrolment detail = staff.detail(enrolment).orElseThrow();

		assertThat(detail.progress()).hasSize(1);
		assertThat(detail.progress().get(0).watchedPercent()).isEqualTo(50);
		assertThat(detail.progress().get(0).done()).isFalse();
		assertThat(detail.progressPercent()).isZero();
	}

	@Test
	void aClassMarkedDoneCountsTowardsTheCourse() {
		insertProgress(student, classItem, "[[0,1800]]", true);

		LmsStaffEnrolments.StaffEnrolment detail = staff.detail(enrolment).orElseThrow();

		assertThat(detail.progress().get(0).watchedPercent()).isEqualTo(100);
		assertThat(detail.progress().get(0).done()).isTrue();
		assertThat(detail.progressPercent()).isEqualTo(100);
	}

	@Test
	void anUnknownEnrolmentHasNoDetail() {
		Optional<LmsStaffEnrolments.StaffEnrolment> none = staff.detail(UUID.randomUUID());

		assertThat(none).isEmpty();
		assertThat(drafts.liveItems(course)).hasSize(1);
	}

	private void insertProgress(UUID studentId, UUID itemId, String seconds, boolean done) {
		jdbc.update("""
				insert into lms_progress (student_id, item_id, course_id, seconds, done, done_at, last_opened_at)
				values (?, ?, ?, cast(? as jsonb), ?, ?, now())
				""", studentId, itemId, course, seconds, done, done ? java.sql.Timestamp.from(NOW) : null);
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
