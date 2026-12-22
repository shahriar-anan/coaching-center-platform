package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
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
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * The callbacks of a course order (plan section 7, as the exam orders): the IPN and the return in either order, repeats, failed and
 * cancelled answers, a wrong amount, an unreachable gateway, and a purchase again after an enrolment has ended.
 */
@SpringBootTest
@Transactional
@Import(LmsOrderCallbackIT.ClockConfig.class)
class LmsOrderCallbackIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final BigDecimal PRICE = new BigDecimal("5400");

	@Autowired
	private LmsOrderService orders;

	@Autowired
	private FakeLiveExamPaymentGateway gateway;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID student;

	private UUID course;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		gateway.reset();
		UUID creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		LmsCourseDraft draft = new LmsCourseDraft("Civil law", "দেওয়ানি আইন", "", "", "", "", category, null, PRICE, null, null,
				false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), List.of(), null, List.of(), null, null, null);
		course = LmsTestData.course(jdbc, creator, draft, "PUBLISHED");
	}

	@Test
	void theIpnThenTheReturnMakesOnePaymentAndOneEnrolment() {
		String tran = started();

		orders.ipn(tran, null, "val-1");
		LmsOrderResult returned = orders.returned(tran, null, "val-1");

		assertThat(returned.status()).isEqualTo("SUCCEEDED");
		assertThat(paymentCount()).isEqualTo(1);
		assertThat(enrolmentCount()).isEqualTo(1);
	}

	@Test
	void theReturnThenTheIpnMakesOnePaymentAndOneEnrolment() {
		String tran = started();

		LmsOrderResult returned = orders.returned(tran, null, "val-1");
		orders.ipn(tran, null, "val-1");

		assertThat(returned.status()).isEqualTo("SUCCEEDED");
		assertThat(paymentCount()).isEqualTo(1);
		assertThat(enrolmentCount()).isEqualTo(1);
	}

	@Test
	void aRepeatedIpnAddsNothing() {
		String tran = started();

		orders.ipn(tran, null, "val-1");
		orders.ipn(tran, null, "val-1");
		orders.returned(tran, null, "val-1");

		assertThat(paymentCount()).isEqualTo(1);
		assertThat(enrolmentCount()).isEqualTo(1);
	}

	@Test
	void aPaidResultCarriesItsReceiptAndTheCourseTitle() {
		String tran = started();

		LmsOrderResult result = orders.ipn(tran, null, "val-1");

		assertThat(result.receiptNo()).startsWith("CR-2026-");
		assertThat(result.courseTitleEn()).isEqualTo("Civil law");
		assertThat(result.amount()).isEqualByComparingTo(PRICE);
	}

	@Test
	void aPaymentThatIsNotValidFailsTheOrderAndGivesNoEnrolment() {
		String tran = started();
		gateway.mode(FakeLiveExamPaymentGateway.Mode.INVALID);

		LmsOrderResult result = orders.ipn(tran, null, "val-1");

		assertThat(result.status()).isEqualTo("FAILED");
		assertThat(enrolmentCount()).isZero();
		assertThat(paymentCount()).isZero();
	}

	@Test
	void aPaymentForAnotherAmountFailsTheOrder() {
		String tran = started();
		// The gateway holds the amount of the session it started; a different amount there is a payment for something else.
		gateway.start(new LiveExamPaymentGateway.Checkout(tran, new BigDecimal("1.00"), "BDT", "x", "x", "", "0170", "/x", "x"));

		LmsOrderResult result = orders.ipn(tran, null, "val-1");

		assertThat(result.status()).isEqualTo("FAILED");
		assertThat(enrolmentCount()).isZero();
	}

	@Test
	void aFailedOrCancelledAnswerFromTheGatewayIsKept() {
		String failed = started();
		gateway.lookup(LiveExamPaymentGateway.Lookup.Kind.FAILED);
		assertThat(orders.returned(failed, null, null).status()).isEqualTo("FAILED");

		String cancelled = started();
		gateway.lookup(LiveExamPaymentGateway.Lookup.Kind.CANCELLED);
		assertThat(orders.returned(cancelled, null, null).status()).isEqualTo("CANCELLED");
		assertThat(enrolmentCount()).isZero();
	}

	@Test
	void aPaidOrderIsNotUnpaidByALaterAnswer() {
		String tran = started();
		orders.ipn(tran, null, "val-1");
		gateway.lookup(LiveExamPaymentGateway.Lookup.Kind.FAILED);

		assertThat(orders.returned(tran, null, null).status()).isEqualTo("SUCCEEDED");
		assertThat(paymentCount()).isEqualTo(1);
	}

	@Test
	void anUnreachableGatewayLeavesTheOrderPendingForTheReturnAndRefusesTheIpn() {
		String tran = started();
		gateway.mode(FakeLiveExamPaymentGateway.Mode.UNREACHABLE);

		assertThat(orders.returned(tran, null, "val-1").status()).isEqualTo("INITIATED");
		assertThatThrownBy(() -> orders.ipn(tran, null, "val-1"))
			.isInstanceOf(ApiException.class)
			.satisfies(error -> assertThat(((ApiException) error).code()).isEqualTo(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE));
		assertThat(paymentCount()).isZero();
	}

	@Test
	void aPaymentForACancelledOrderIsStillRecorded() {
		String first = started();
		started();

		LmsOrderResult result = orders.ipn(first, null, "val-1");

		assertThat(result.status()).isEqualTo("SUCCEEDED");
		assertThat(enrolmentCount()).isEqualTo(1);
	}

	@Test
	void aPurchaseAfterAnEndedEnrolmentMakesANewOneAndEndsTheOld() {
		String first = started();
		orders.ipn(first, null, "val-1");
		jdbc.update("update lms_enrolments set access_ends_at = ? where course_id = ?",
				Timestamp.from(Instant.parse("2026-11-10T00:00:00Z")), course);

		String again = started();
		orders.ipn(again, null, "val-2");

		assertThat(jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ? and revoked_at is null",
				Integer.class, course)).isEqualTo(1);
		assertThat(enrolmentCount()).isEqualTo(2);
		assertThat(paymentCount()).isEqualTo(2);
	}

	/** Starts a full purchase of the course and returns its tran id. */
	private String started() {
		return orders.initiate(student, new LmsOrderRequest(course, LmsOrderRequest.FULL, null)).tranId();
	}

	private int enrolmentCount() {
		return jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ?", Integer.class, course);
	}

	private int paymentCount() {
		return jdbc.queryForObject("select count(*) from lms_payments p join lms_enrolments e on e.id = p.enrolment_id "
				+ "where e.course_id = ?", Integer.class, course);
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
