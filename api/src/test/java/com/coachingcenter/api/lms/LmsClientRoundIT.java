package com.coachingcenter.api.lms;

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
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.FieldErrorDetail;
import com.coachingcenter.api.exams.FakeLiveExamPaymentGateway;
import com.coachingcenter.api.lms.learn.LearnCourseReader;
import com.coachingcenter.api.lms.learn.LearnViews;
import com.coachingcenter.api.lms.money.LmsOrderRequest;
import com.coachingcenter.api.lms.money.LmsOrderService;
import com.coachingcenter.api.lms.money.LmsOrderStarted;
import com.coachingcenter.api.lms.staff.LmsDraftChecks;

/**
 * Client round, courses (plan F2 and F3): the planned counts, the discount for full payment only, the taka discount, and the
 * instalment order. Against real PostgreSQL, rolled back after each test. The plain rules are in {@code LmsCourseRulesTest}.
 */
@SpringBootTest
@Transactional
@Import(LmsClientRoundIT.ClockConfig.class)
class LmsClientRoundIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final Instant END = Instant.parse("2027-01-01T00:00:00Z");

	private static final BigDecimal INSTALMENT = new BigDecimal("4000.00");

	@Autowired
	private LmsDraftChecks checks;

	@Autowired
	private LearnCourseReader reader;

	@Autowired
	private LmsOrderService orders;

	@Autowired
	private FakeLiveExamPaymentGateway gateway;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID creator;

	private UUID student;

	private UUID category;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		gateway.reset();
		creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		category = LmsTestData.category(jdbc, "Law", "আইন");
	}

	@Test
	void savingWithoutPlannedCountsRefusesTheClassesFirst() {
		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), null, null, null, null, List.of()), false));

		assertThat(fields(error)).containsExactly("plannedClasses");
	}

	@Test
	void savingWithoutPlannedExamsRefusesTheExams() {
		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, null, null, null, List.of()), false));

		assertThat(fields(error)).containsExactly("plannedExams");
	}

	@Test
	void plannedCountsAboveTheLimitAreRefused() {
		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 1000, 5, null, null, List.of()), false));

		assertThat(fields(error)).containsExactly("plannedClasses");
	}

	@Test
	void savedPlannedCountsShowOnTheCardAsTyped() {
		LmsCourseDraft saved = checks.check(draft(new BigDecimal("12000"), 15, 5, null, null, List.of()), false);
		UUID course = LmsTestData.course(jdbc, creator, saved, "PUBLISHED");

		LearnViews.Card card = reader.card(course, saved, Optional.empty(), false);

		assertThat(card.plannedClasses()).isEqualTo(15);
		assertThat(card.plannedExams()).isEqualTo(5);
		assertThat(card.classCount()).isZero();
	}

	@Test
	void percentAndAmountTogetherAreRefused() {
		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, 10, new BigDecimal("2000"), List.of()),
				false));

		assertThat(error.getMessage()).isEqualTo("courses.errors.discountBoth");
	}

	@Test
	void anAmountAtOrAbovePriceIsRefused() {
		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, null, new BigDecimal("12000"), List.of()),
				false));

		assertThat(error.getMessage()).isEqualTo("courses.errors.discountAmount");
	}

	@Test
	void anAmountBelowOneTakaOrWithThreeDecimalsIsRefused() {
		ApiException tiny = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, null, new BigDecimal("0.50"), List.of()),
				false));
		ApiException threeDecimals = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, null,
				new BigDecimal("10.005"), List.of()), false));

		assertThat(tiny.getMessage()).isEqualTo("courses.errors.discountAmount");
		assertThat(threeDecimals.getMessage()).isEqualTo("courses.errors.discountAmount");
	}

	@Test
	void aThirdPartDueOnTheSameDayAsTheSecondIsRefused() {
		LmsPaymentOption option = option(part(1, 0), part(2, 30), part(3, 30));

		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, null, null, List.of(option)), false));

		assertThat(error.getMessage()).isEqualTo("courses.errors.partOrder");
	}

	@Test
	void increasingDaysAreSaved() {
		LmsPaymentOption option = option(part(1, 0), part(2, 30), part(3, 60));

		LmsCourseDraft saved = checks.check(draft(new BigDecimal("12000"), 15, 5, null, null, List.of(option)), false);

		assertThat(saved.paymentOptions()).hasSize(1);
		assertThat(saved.paymentOptions().get(0).parts()).hasSize(3);
	}

	@Test
	void theSecondPartMayFallOnAPastFixedDateBecauseItIsNotComparedWithTheFirst() {
		LmsPaymentOption option = option(part(1, 0), fixed(2, "2026-11-13"), fixed(3, "2026-11-27"));

		LmsCourseDraft saved = checks.check(draft(new BigDecimal("12000"), 15, 5, null, null, List.of(option)), false);

		assertThat(saved.paymentOptions().get(0).parts()).hasSize(3);
	}

	@Test
	void fixedDatesOutOfOrderAreRefused() {
		LmsPaymentOption option = option(part(1, 0), fixed(2, "2026-12-10"), fixed(3, "2026-12-01"));

		ApiException error = refused(() -> checks.check(draft(new BigDecimal("12000"), 15, 5, null, null, List.of(option)), false));

		assertThat(error.getMessage()).isEqualTo("courses.errors.partOrder");
	}

	@Test
	void theAmountDiscountIsForFullPaymentOnly() {
		LmsCourseDraft saved = checks.check(draft(new BigDecimal("12000"), 15, 5, null, new BigDecimal("2000"),
				List.of(instalments())), false);
		UUID course = LmsTestData.course(jdbc, creator, saved, "PUBLISHED");

		LearnViews.Card card = reader.card(course, saved, Optional.empty(), false);
		List<LmsStanding.ResolvedOption> options = reader.options(saved);

		assertThat(card.pricing().effectivePrice()).isEqualByComparingTo("10000");
		assertThat(card.pricing().discountPercent()).isEqualTo(17);
		assertThat(options).hasSize(1);
		assertThat(options.get(0).parts().get(0).amount()).isEqualByComparingTo(INSTALMENT);
		assertThat(options.get(0).total()).isEqualByComparingTo("12000");

		LmsOrderStarted full = orders.initiate(student, new LmsOrderRequest(course, LmsOrderRequest.FULL, null));
		LmsOrderStarted instalment = orders.initiate(student, new LmsOrderRequest(course, LmsOrderRequest.INSTALMENT,
				saved.paymentOptions().get(0).id()));

		assertThat(full.amount()).isEqualByComparingTo("10000");
		assertThat(instalment.amount()).isEqualByComparingTo(INSTALMENT);
		assertThat(jdbc.queryForObject("select discount_percent from lms_orders where tran_id = ?", Integer.class, instalment.tranId()))
			.isNull();
	}

	@Test
	void aPercentDiscountDoesNotDiscountTheInstalments() {
		LmsCourseDraft saved = checks.check(draft(new BigDecimal("12000"), 15, 5, 10, null, List.of(instalments())), false);
		UUID course = LmsTestData.course(jdbc, creator, saved, "PUBLISHED");

		List<LmsStanding.ResolvedOption> options = reader.options(saved);
		LmsOrderStarted full = orders.initiate(student, new LmsOrderRequest(course, LmsOrderRequest.FULL, null));

		assertThat(options.get(0).parts().get(0).amount()).isEqualByComparingTo(INSTALMENT);
		assertThat(full.amount()).isEqualByComparingTo("10800");
	}

	private LmsCourseDraft draft(BigDecimal price, Integer plannedClasses, Integer plannedExams, Integer percent, BigDecimal amount,
			List<LmsPaymentOption> options) {
		return new LmsCourseDraft("Criminal law", "ফৌজদারি আইন", "", "", "", "", category, null, price, percent,
				percent == null && amount == null ? null : END, false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null,
				List.of(), options, null, List.of(), plannedClasses, plannedExams, amount);
	}

	/** Three parts of 4,000, the second and third 30 and 60 days after today. */
	private static LmsPaymentOption instalments() {
		return option(new LmsOptionPart(1, INSTALMENT, 0, null), new LmsOptionPart(2, INSTALMENT, 30, null),
				new LmsOptionPart(3, INSTALMENT, 60, null));
	}

	private static LmsPaymentOption option(LmsOptionPart... parts) {
		return new LmsPaymentOption(UUID.randomUUID(), "Instalments", "কিস্তি", List.of(parts));
	}

	private static LmsOptionPart part(int seq, int days) {
		return new LmsOptionPart(seq, new BigDecimal("4000"), days, null);
	}

	private static LmsOptionPart fixed(int seq, String date) {
		return new LmsOptionPart(seq, new BigDecimal("4000"), null, LocalDate.parse(date));
	}

	private static ApiException refused(Runnable action) {
		try {
			action.run();
		}
		catch (ApiException error) {
			return error;
		}
		throw new AssertionError("Expected a refusal, but the save went through.");
	}

	@SuppressWarnings("unchecked")
	private static List<String> fields(ApiException error) {
		return ((List<FieldErrorDetail>) error.details()).stream().map(FieldErrorDetail::field).toList();
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(NOW);
		}

		@Bean
		@Primary
		FakeLiveExamPaymentGateway fakeGateway() {
			return new FakeLiveExamPaymentGateway();
		}

	}

}
