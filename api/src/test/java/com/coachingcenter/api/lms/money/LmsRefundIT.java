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
 * A refund (plan section 5 and section 7): a refund row for the amount, and the enrolment revoked with the reason "Refunded". The amount is
 * at most what was paid. Rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsRefundIT.ClockConfig.class)
class LmsRefundIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	@Autowired
	private LmsOfficeService office;

	@Autowired
	private LmsEnrolmentReader enrolments;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID master;

	private UUID enrolment;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		master = LmsTestData.user(jdbc, "MASTER_ADMIN");
		UUID student = LmsTestData.user(jdbc, "STUDENT");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		UUID course = LmsTestData.course(jdbc, master,
				LmsTestData.draft("Evidence", new BigDecimal("5400"), 3, category, List.of()), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, master, new BigDecimal("5400"),
				List.of(new LmsTestData.Part(new BigDecimal("5400"), LocalDate.of(2026, 12, 20))));
		office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("1000"), "CASH", "ref-1", LocalDate.of(2026, 11, 20), null));
	}

	@Test
	void aRefundKeepsTheMethodItWentBackBy() {
		office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("1000"), "CASH", "ref-1", LocalDate.of(2026, 11, 20), null));

		office.refund(enrolment, master, new BigDecimal("500"), "Returned", "BKASH");

		assertThat(jdbc.queryForObject("select method from lms_payments where enrolment_id = ? and refund", String.class, enrolment))
			.isEqualTo("BKASH");
	}

	@Test
	void aPartialRefundRecordsARowAndRevokesTheEnrolment() {
		office.refund(enrolment, master, new BigDecimal("400"), "Returned the book");

		assertThat(jdbc.queryForObject("select amount from lms_payments where enrolment_id = ? and refund = true", BigDecimal.class,
				enrolment)).isEqualByComparingTo("400");
		assertThat(enrolments.paid(enrolment)).isEqualByComparingTo("600");
		LmsEnrolmentReader.Enrolment own = enrolments.byId(enrolment).orElseThrow();
		assertThat(own.revokedAt()).isNotNull();
		assertThat(jdbc.queryForObject("select revoke_reason from lms_enrolments where id = ?", String.class, enrolment))
			.isEqualTo(LmsOfficeService.REFUNDED_REASON);
		assertThat(enrolments.standingOf(own).status()).isEqualTo(LmsEnrolmentStatus.REVOKED);
	}

	@Test
	void theAmountMustBeAtMostWhatWasPaid() {
		assertThatThrownBy(() -> office.refund(enrolment, master, new BigDecimal("1001"), "Too much"))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).getMessage()).isEqualTo("courses.errors.refundAmount"));
		assertThat(enrolments.byId(enrolment).orElseThrow().revokedAt()).isNull();
	}

	@Test
	void aReasonIsRequired() {
		assertThatThrownBy(() -> office.refund(enrolment, master, new BigDecimal("100"), " "))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).getMessage()).isEqualTo("courses.errors.reasonRequired"));
	}

	@Test
	void aRefundOfNothingPaidIsRefused() {
		UUID other = LmsTestData.enrolment(jdbc, courseOf(enrolment), LmsTestData.user(jdbc, "STUDENT"), master, BigDecimal.ONE,
				List.of(new LmsTestData.Part(BigDecimal.ONE, LocalDate.of(2026, 12, 20))));

		assertThatThrownBy(() -> office.refund(other, master, BigDecimal.ONE, "Nothing paid"))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).getMessage()).isEqualTo("courses.errors.refundAmount"));
	}

	private UUID courseOf(UUID enrolmentId) {
		return jdbc.queryForObject("select course_id from lms_enrolments where id = ?", UUID.class, enrolmentId);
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
