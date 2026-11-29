package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;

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
import com.coachingcenter.api.finance.FinanceService;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * Course money in the finance report (plan section 7): payments count as their own income line, refunds as their own expense line, and a
 * voided payment counts for nothing. Rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsFinanceIT.ClockConfig.class)
class LmsFinanceIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	@Autowired
	private FinanceService finance;

	@Autowired
	private LmsOfficeService office;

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
		UUID category = LmsTestData.category(jdbc, "Law", "à¦†à¦‡à¦¨");
		UUID course = LmsTestData.course(jdbc, master,
				LmsTestData.draft("Finance course", new BigDecimal("5400"), 3, category, List.of()), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, master, new BigDecimal("5400"),
				List.of(new LmsTestData.Part(new BigDecimal("5400"), LocalDate.of(2026, 12, 20))));
	}

	@Test
	void paymentsAreIncomeRefundsAreExpenseAndVoidsCountForNothing() {
		// The report sums every course payment, and other tests leave some behind, so the test compares before and after.
		FinanceService.Summary before = finance.summary("2026-11-01", "2026-11-30", null, null);
		office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("1000"), "CASH", "ref-1", LocalDate.of(2026, 11, 20), null));
		UUID voided = office.recordPayment(enrolment, master, Role.MASTER_ADMIN,
				new LmsOfficeService.LmsRecordPaymentInput(new BigDecimal("500"), "CASH", "ref-1", LocalDate.of(2026, 11, 20), null));
		office.voidPayment(voided, master, "Entered twice");
		office.refund(enrolment, master, new BigDecimal("300"), "Returned");

		FinanceService.Summary summary = finance.summary("2026-11-01", "2026-11-30", null, null);

		assertThat(added(before, summary, FinanceService.COURSE_PAYMENTS)).isEqualByComparingTo("1000");
		assertThat(source(summary, FinanceService.COURSE_PAYMENTS).count() - count(before, FinanceService.COURSE_PAYMENTS)).isEqualTo(1);
		assertThat(source(summary, FinanceService.COURSE_PAYMENTS).direction()).isEqualTo("INCOME");
		assertThat(added(before, summary, FinanceService.COURSE_REFUNDS)).isEqualByComparingTo("300");
		assertThat(source(summary, FinanceService.COURSE_REFUNDS).direction()).isEqualTo("EXPENSE");
	}

	private static FinanceService.SourceTotal source(FinanceService.Summary summary, String name) {
		return summary.sources().stream().filter(total -> total.source().equals(name)).findFirst().orElseThrow();
	}

	private static BigDecimal added(FinanceService.Summary before, FinanceService.Summary after, String name) {
		BigDecimal earlier = before.sources().stream().filter(total -> total.source().equals(name))
				.map(FinanceService.SourceTotal::total).findFirst().orElse(BigDecimal.ZERO);
		return source(after, name).total().subtract(earlier);
	}

	private static long count(FinanceService.Summary summary, String name) {
		return summary.sources().stream().filter(total -> total.source().equals(name)).mapToLong(FinanceService.SourceTotal::count)
				.sum();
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
