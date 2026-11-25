package com.coachingcenter.api.lms.learn;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.lms.LmsTestData;

/** Enrolment shortcuts for the learn tests: a fully paid enrolment, an unpaid part past its grace days, and a part due soon. */
final class LearnTestData {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private LearnTestData() {
	}

	/** A FULL enrolment of the total, paid in full today: every paid item is open. */
	static UUID paidInFull(JdbcTemplate jdbc, UUID course, UUID student, UUID admin, int total) {
		UUID enrolment = LmsTestData.enrolment(jdbc, course, student, admin, BigDecimal.valueOf(total),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(total), today().minusDays(5))));
		LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(total), today(), false, admin);
		return enrolment;
	}

	/** An enrolment with its whole amount due ten days ago and nothing paid: past the grace days, so the paid items are locked. */
	static UUID locked(JdbcTemplate jdbc, UUID course, UUID student, UUID admin, int total) {
		return LmsTestData.enrolment(jdbc, course, student, admin, BigDecimal.valueOf(total),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(total), today().minusDays(10))));
	}

	static LocalDate today() {
		return LocalDate.now(DHAKA);
	}

}
