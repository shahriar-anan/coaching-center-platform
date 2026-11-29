package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mockingDetails;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.community.LmsNoticeWriter;

/**
 * The course job's reminders (plan sections 6 and 12): each goes out on its exact Dhaka day, once per part, and the job does nothing
 * while the switch is off.
 */
@SpringBootTest
@Transactional
@Import(LmsReminderJobIT.ClockConfig.class)
class LmsReminderJobIT extends PostgresIntegrationTest {

	private static final LocalDate TODAY = LocalDate.of(2026, 11, 20);

	private static final BigDecimal PART = new BigDecimal("1980");

	/** The enrolments this test made. Other tests leave theirs in the database, and the job reminds those too. */
	private final List<String> own = new ArrayList<>();

	@Autowired
	private LmsDailyJob job;

	/** Stands in for the real writer, which is the primary {@code LmsNotices}; the calls it gets are the reminders. */
	@MockitoBean
	private LmsNoticeWriter notices;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID creator;

	private UUID category;

	private UUID course;

	@BeforeEach
	void setUp() {
		clock.set(Instant.parse("2026-11-20T06:00:00Z"));
		creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		category = LmsTestData.category(jdbc, "Law", "আইন");
		course = LmsTestData.course(jdbc, creator,
				LmsTestData.draft("Procedure", new BigDecimal("5940"), 3, category, List.of()), "PUBLISHED");
	}

	@Test
	void aDueSoonDueTodayAndOverdueEachFireOnTheirOwnDay() {
		UUID enrolment = enrolment(List.of(TODAY.plusDays(3), TODAY, TODAY.minusDays(1)), List.of(false, false, false));

		job.run(TODAY);

		assertThat(calls()).containsExactlyInAnyOrder(
				"dueSoon:" + enrolment + ":1", "dueToday:" + enrolment + ":2", "overdue:" + enrolment + ":3");
	}

	@Test
	void aPaidPartGetsNoReminder() {
		UUID enrolment = enrolment(List.of(TODAY), List.of(true));

		job.run(TODAY);

		assertThat(calls()).doesNotContain("dueToday:" + enrolment + ":1");
	}

	@Test
	void theLockNoticeFallsOnTheLockDay() {
		// Due four days ago with three grace days: the lock is today.
		UUID enrolment = enrolment(List.of(TODAY.minusDays(4)), List.of(false));

		job.run(TODAY);

		assertThat(calls()).contains("locked:" + enrolment);
	}

	@Test
	void theAccessEndingNoticeComesSevenDaysBeforeTheLastDay() {
		UUID enrolment = enrolment(List.of(TODAY.plusDays(30)), List.of(true));
		// The last day of access is 27 November in Dhaka; the access ends at the end of that day.
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?",
				Timestamp.from(LmsStanding.endOfDhakaDay(LocalDate.of(2026, 11, 27))), enrolment);

		job.run(TODAY);

		assertThat(calls()).contains("accessEnding:" + enrolment);
	}

	@Test
	void noReminderIsSentOnAnOrdinaryDay() {
		enrolment(List.of(TODAY.plusDays(20)), List.of(false));

		job.run(TODAY);

		assertThat(calls()).isEmpty();
	}

	@Test
	void theDailyJobDoesNothingWhileTheSwitchIsOff() {
		enrolment(List.of(TODAY), List.of(false));

		job.daily();

		assertThat(calls()).isEmpty();
	}

	/** An enrolment on the course with one part per due day, each paid or not, and its own student. */
	private UUID enrolment(List<LocalDate> dues, List<Boolean> paid) {
		UUID student = LmsTestData.user(jdbc, "STUDENT");
		List<LmsTestData.Part> parts = new ArrayList<>();
		for (LocalDate due : dues) {
			parts.add(new LmsTestData.Part(PART, due));
		}
		UUID enrolment = LmsTestData.enrolment(jdbc, course, student, creator, PART.multiply(BigDecimal.valueOf(dues.size())), parts);
		for (int index = 0; index < dues.size(); index++) {
			if (paid.get(index)) {
				LmsTestData.payment(jdbc, enrolment, PART, dues.get(index), false, null);
			}
		}
		own.add(enrolment.toString());
		return enrolment;
	}

	/** Each notice the job sent for this test's enrolments, as {@code kind:enrolment[:part]}. */
	private List<String> calls() {
		return mockingDetails(notices).getInvocations().stream()
				.map(call -> call.getMethod().getName().replace("instalmentDue", "due").replace("instalmentOverdue", "overdue") + ":"
						+ Arrays.stream(call.getArguments()).map(String::valueOf).collect(Collectors.joining(":")))
				.filter(call -> own.stream().anyMatch(call::contains))
				.toList();
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(Instant.parse("2026-11-20T06:00:00Z"));
		}

	}

}
