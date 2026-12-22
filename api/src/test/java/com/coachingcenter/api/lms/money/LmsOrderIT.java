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
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.FakeLiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsOptionPart;
import com.coachingcenter.api.lms.LmsPaymentOption;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * Course orders (plan section 7): the amount each purchase quotes, the enrolment a first payment makes, later parts, the balance, the
 * refusals, and a second open order cancelling the first. Against real PostgreSQL, rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsOrderIT.ClockConfig.class)
class LmsOrderIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final BigDecimal PART = new BigDecimal("1980.00");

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
	void aFullPurchaseQuotesThePriceAndTheFirstPaymentMakesTheEnrolment() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of());

		LmsOrderStarted started = orders.initiate(student, new LmsOrderRequest(course, "FULL", null));

		assertThat(started.amount()).isEqualByComparingTo("5400.00");
		assertThat(started.redirectUrl()).contains(started.tranId());
		assertThat(enrolmentCount(course)).isZero();

		LmsOrderResult result = orders.ipn(started.tranId(), null, "val-1");

		assertThat(result.status()).isEqualTo("SUCCEEDED");
		assertThat(result.receiptNo()).startsWith("CR-2026-");
		assertThat(jdbc.queryForObject("select plan from lms_enrolments where course_id = ?", String.class, course)).isEqualTo("FULL");
		assertThat(jdbc.queryForObject("select agreed_total from lms_enrolments where course_id = ?", BigDecimal.class, course))
			.isEqualByComparingTo("5400");
		assertThat(jdbc.queryForObject("select count(*) from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id "
				+ "where e.course_id = ?", Integer.class, course)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from lms_payments p join lms_enrolments e on e.id = p.enrolment_id "
				+ "where e.course_id = ? and p.amount = 5400 and p.method = 'SSLCOMMERZ'", Integer.class, course)).isEqualTo(1);
	}

	@Test
	void aDiscountInForceLowersTheFullPrice() {
		UUID course = publishedCourse(new BigDecimal("5000"), 20, List.of());

		LmsOrderStarted started = orders.initiate(student, new LmsOrderRequest(course, "FULL", null));

		assertThat(started.amount()).isEqualByComparingTo("4000.00");
		assertThat(jdbc.queryForObject("select discount_percent from lms_orders where tran_id = ?", Integer.class, started.tranId()))
			.isEqualTo(20);
	}

	@Test
	void anInstalmentPaysTheFirstPartAndTheEnrolmentTakesTheOptionParts() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));

		LmsOrderStarted started = orders.initiate(student, new LmsOrderRequest(course, "INSTALMENT", optionId(course)));

		assertThat(started.amount()).isEqualByComparingTo(PART);
		orders.ipn(started.tranId(), null, "val-1");

		assertThat(jdbc.queryForObject("select plan from lms_enrolments where course_id = ?", String.class, course)).isEqualTo("INSTALMENT");
		assertThat(jdbc.queryForObject("select count(*) from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id "
				+ "where e.course_id = ?", Integer.class, course)).isEqualTo(3);
		assertThat(jdbc.queryForObject("select due_on from lms_instalments i join lms_enrolments e on e.id = i.enrolment_id "
				+ "where e.course_id = ? and i.seq = 2", LocalDate.class, course)).isEqualTo(LocalDate.of(2026, 12, 20));
	}

	@Test
	void aLaterPartPaysTheNextPartDue() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));
		payFirst(course, "INSTALMENT");

		LmsOrderStarted next = orders.initiate(student, new LmsOrderRequest(course, "INSTALMENT", null));

		assertThat(next.amount()).isEqualByComparingTo(PART);
		LmsOrderResult result = orders.ipn(next.tranId(), null, "val-2");
		assertThat(result.status()).isEqualTo("SUCCEEDED");
		assertThat(paidTotal(course)).isEqualByComparingTo("3960");
		assertThat(enrolmentCount(course)).isEqualTo(1);
	}

	@Test
	void anArchivedCourseStillTakesItsStudentsLaterParts() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));
		payFirst(course, "INSTALMENT");
		jdbc.update("update lms_courses set status = 'ARCHIVED' where id = ?", course);

		LmsOrderStarted next = orders.initiate(student, new LmsOrderRequest(course, "INSTALMENT", null));

		assertThat(next.amount()).isEqualByComparingTo(PART);
		assertThat(orders.ipn(next.tranId(), null, "val-archived").status()).isEqualTo("SUCCEEDED");
		assertThat(paidTotal(course)).isEqualByComparingTo("3960");
	}

	@Test
	void theBalancePaysEverythingLeft() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));
		payFirst(course, "INSTALMENT");

		LmsOrderStarted balance = orders.initiate(student, new LmsOrderRequest(course, "BALANCE", null));

		assertThat(balance.amount()).isEqualByComparingTo("3960.00");
		orders.ipn(balance.tranId(), null, "val-3");
		assertThat(paidTotal(course)).isEqualByComparingTo("5940");
	}

	@Test
	void aSecondPurchaseWhileOneHoldsTheCourseIsRefused() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of());
		payFirst(course, "FULL");

		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(course, "FULL", null)), "courses.errors.alreadyEnrolled");
	}

	@Test
	void aLaterPartWithoutAnEnrolmentIsRefused() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));

		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(course, "INSTALMENT", null)), "courses.errors.notEnrolled");
		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(course, "BALANCE", null)), "courses.errors.notEnrolled");
	}

	@Test
	void aBalanceWhenNothingIsDueIsRefused() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));
		payFirst(course, "FULL");

		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(course, "BALANCE", null)), "courses.errors.nothingDue");
	}

	@Test
	void aFreeCourseCannotBeBoughtAndAnUnknownOptionIsNotFound() {
		UUID free = publishedCourse(BigDecimal.ZERO, null, List.of());
		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(free, "FULL", null)), "courses.errors.freeCourse");

		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of(threePartOption()));
		assertThatThrownBy(() -> orders.initiate(student, new LmsOrderRequest(course, "INSTALMENT", UUID.randomUUID())))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
	}

	@Test
	void aDraftIsNotFoundAndAnArchivedCourseIsNotOnSale() {
		UUID draft = course(new BigDecimal("5400"), null, List.of(), "DRAFT");
		assertThatThrownBy(() -> orders.initiate(student, new LmsOrderRequest(draft, "FULL", null)))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));

		UUID archived = course(new BigDecimal("5400"), null, List.of(), "ARCHIVED");
		assertRefused(() -> orders.initiate(student, new LmsOrderRequest(archived, "FULL", null)), "courses.errors.notOnSale");
	}

	@Test
	void aSecondOpenOrderCancelsTheFirst() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of());

		LmsOrderStarted first = orders.initiate(student, new LmsOrderRequest(course, "FULL", null));
		LmsOrderStarted second = orders.initiate(student, new LmsOrderRequest(course, "FULL", null));

		assertThat(statusOf(first.tranId())).isEqualTo("CANCELLED");
		assertThat(statusOf(second.tranId())).isEqualTo("INITIATED");
	}

	@Test
	void aPaidCourseOrderOfAnotherStudentIsNotReadBackByThisStudent() {
		UUID course = publishedCourse(new BigDecimal("5400"), null, List.of());
		LmsOrderStarted started = orders.initiate(student, new LmsOrderRequest(course, "FULL", null));

		UUID other = LmsTestData.user(jdbc, "STUDENT");
		assertThatThrownBy(() -> orders.get(started.tranId(), other))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
	}

	private void payFirst(UUID course, String purpose) {
		LmsOrderStarted started = orders.initiate(student, new LmsOrderRequest(course, purpose,
				"INSTALMENT".equals(purpose) ? optionId(course) : null));
		orders.ipn(started.tranId(), null, "val-" + started.tranId());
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

	private UUID publishedCourse(BigDecimal price, Integer discountPercent, List<LmsPaymentOption> options) {
		return course(price, discountPercent, options, "PUBLISHED");
	}

	private UUID course(BigDecimal price, Integer discountPercent, List<LmsPaymentOption> options, String status) {
		LmsCourseDraft draft = new LmsCourseDraft("Criminal law", "ফৌজদারি আইন", "", "", "", "", category, null, price,
				discountPercent, discountPercent == null ? null : Instant.parse("2027-01-01T00:00:00Z"), false, 3,
				new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), options, null, List.of(), null, null, null);
		return LmsTestData.course(jdbc, creator, draft, status);
	}

	private static LmsPaymentOption threePartOption() {
		return new LmsPaymentOption(UUID.fromString("0a7c0000-0000-4000-8000-000000000001"), "Three parts", "তিন কিস্তি",
				List.of(new LmsOptionPart(1, PART, 0, null), new LmsOptionPart(2, PART, 30, null),
						new LmsOptionPart(3, PART, 60, null)));
	}

	private UUID optionId(UUID course) {
		return threePartOption().id();
	}

	private int enrolmentCount(UUID course) {
		return jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ?", Integer.class, course);
	}

	private BigDecimal paidTotal(UUID course) {
		return jdbc.queryForObject("select coalesce(sum(p.amount), 0) from lms_payments p join lms_enrolments e on e.id = p.enrolment_id "
				+ "where e.course_id = ? and p.voided_at is null", BigDecimal.class, course);
	}

	private String statusOf(String tranId) {
		return jdbc.queryForObject("select status from lms_orders where tran_id = ?", String.class, tranId);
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
