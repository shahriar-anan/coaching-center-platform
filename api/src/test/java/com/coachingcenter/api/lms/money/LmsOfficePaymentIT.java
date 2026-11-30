package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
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
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * Office payments by staff (plan section 7): the amount and day rules, the review of a System Admin's entry, and a void that makes the
 * enrolment owe again. Rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsOfficePaymentIT.ClockConfig.class)
class LmsOfficePaymentIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final BigDecimal PART = new BigDecimal("5400");

	@Autowired
	private LmsOfficeService office;

	@Autowired
	private LmsEnrolmentReader enrolments;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID master;

	private UUID student;

	private UUID course;

	private UUID enrolment;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		master = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		course = LmsTestData.course(jdbc, master,
				LmsTestData.draft("Constitution", PART, 3, category, List.of()), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, master, PART, List.of(new LmsTestData.Part(PART, LocalDate.of(2026, 12, 20))));
	}

	@Test
	void theMasterAdminsPaymentCountsAgainstTheEnrolment() {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("1000", "CASH", LocalDate.of(2026, 11, 20)));

		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("1000");
		assertThat(jdbc.queryForObject("select review_status from lms_payments where id = ?", String.class, payment)).isEqualTo("NONE");
		assertThat(jdbc.queryForObject("select recorded_by_role from lms_payments where id = ?", String.class, payment))
			.isEqualTo("MASTER_ADMIN");
	}

	@Test
	void aSystemAdminsPaymentWaitsForTheMasterAdminToReviewIt() {
		UUID sysAdmin = LmsTestData.user(jdbc, "SYSTEM_ADMIN");
		UUID payment = office.recordPayment(enrolment, sysAdmin, Role.SYSTEM_ADMIN, input("1000", "BKASH", LocalDate.of(2026, 11, 20)));

		assertThat(reviewStatus(payment)).isEqualTo("TO_REVIEW");
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("1000");

		office.markReviewed(payment, master);
		assertThat(reviewStatus(payment)).isEqualTo("REVIEWED");
	}

	@Test
	void theAmountAndTheDayAreChecked() {
		assertRefused(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("0", "CASH", LocalDate.of(2026, 11, 20))),
				"courses.errors.amount");
		assertRefused(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("6000", "CASH", LocalDate.of(2026, 11, 20))),
				"courses.errors.amountOverDue");
		assertRefused(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("100", "CASH", LocalDate.of(2026, 11, 21))),
				"courses.errors.paidOnFuture");
	}

	@Test
	void anOnlineMethodCannotBeRecordedByHand() {
		assertThatThrownBy(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				input("100", "SSLCOMMERZ", LocalDate.of(2026, 11, 20))))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo(ErrorCode.VALIDATION_FAILED));
	}

	@Test
	void aVoidNeedsAReasonAndMakesTheEnrolmentOweAgain() {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("5400", "CASH", LocalDate.of(2026, 11, 20)));
		assertThatThrownBy(() -> office.voidPayment(payment, master, " "))
			.isInstanceOf(ApiException.class);

		office.voidPayment(payment, master, "Entered twice");

		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("0");
		clock.set(Instant.parse("2027-01-25T06:00:00Z"));
		assertThat(enrolments.standingOf(enrolments.byId(enrolment).orElseThrow()).status()).isEqualTo(LmsEnrolmentStatus.LOCKED);
	}

	@Test
	void aVoidMarksAWaitingReviewAsReviewed() {
		UUID sysAdmin = LmsTestData.user(jdbc, "SYSTEM_ADMIN");
		UUID payment = office.recordPayment(enrolment, sysAdmin, Role.SYSTEM_ADMIN, input("1000", "CASH", LocalDate.of(2026, 11, 20)));

		office.voidPayment(payment, master, "Wrong student");

		assertThat(reviewStatus(payment)).isEqualTo("REVIEWED");
		assertThat(jdbc.queryForObject("select voided_at is not null from lms_payments where id = ?", Boolean.class, payment)).isTrue();
	}

	@Test
	void aRevokedEnrolmentTakesNoPayment() {
		office.revoke(enrolment, master, "Left the course");

		assertRefused(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("100", "CASH", LocalDate.of(2026, 11, 20))),
				"courses.errors.enrolmentRevoked");
	}

	@Test
	void aPaymentThatWasRefundedCannotBeVoided() {
		UUID payment = office.recordPayment(enrolment, master, Role.MASTER_ADMIN, input("1000", "CASH", LocalDate.of(2026, 11, 20)));
		office.refund(enrolment, master, new BigDecimal("1000"), "Returned");

		assertRefused(() -> office.voidPayment(payment, master, "Entered twice"), "courses.errors.voidAfterRefund");
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("0");
	}

	private String reviewStatus(UUID payment) {
		return jdbc.queryForObject("select review_status from lms_payments where id = ?", String.class, payment);
	}

	@Test
	void anOfficePaymentNeedsAPrintableReference() {
		for (String reference : new String[] { null, "  ", "রসিদ-১", "x".repeat(101) }) {
			assertThatThrownBy(() -> office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
					new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("100"), "CASH", reference, LocalDate.of(2026, 11, 20), null)))
				.isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.getMessage()).isEqualTo("courses.errors.referenceRequired"));
		}
	}

	private static LmsOfficeService.LmsRecordPaymentInput input(String amount, String method, LocalDate paidOn) {
		return new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal(amount), method, "ref-1", paidOn, null);
	}

	private static void assertRefused(Runnable action, String key) {
		assertThatThrownBy(action::run)
			.isInstanceOf(ApiException.class)
			.satisfies(error -> {
				ApiException refused = (ApiException) error;
				assertThat(refused.code()).isEqualTo(ErrorCode.LMS_REFUSED);
				assertThat(refused.getMessage()).isEqualTo(key);
			});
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
