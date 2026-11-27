package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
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
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.lms.LmsTestData;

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

	@Autowired
	private LmsDailyJob job;

	@Autowired
	private RecordingNotices notices;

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
		notices.calls.clear();
		creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		category = LmsTestData.category(jdbc, "Law", "আইন");
		course = LmsTestData.course(jdbc, creator,
				LmsTestData.draft("Procedure", new BigDecimal("5940"), 3, category, List.of()), "PUBLISHED");
	}

	@Test
	void aDueSoonDueTodayAndOverdueEachFireOnTheirOwnDay() {
		UUID enrolment = enrolment(List.of(TODAY.plusDays(3), TODAY, TODAY.minusDays(1)), List.of(false, false, false));

		job.run(TODAY);

		assertThat(notices.calls).containsExactlyInAnyOrder(
				"dueSoon:" + enrolment + ":1", "dueToday:" + enrolment + ":2", "overdue:" + enrolment + ":3");
	}

	@Test
	void aPaidPartGetsNoReminder() {
		UUID enrolment = enrolment(List.of(TODAY), List.of(true));

		job.run(TODAY);

		assertThat(notices.calls).doesNotContain("dueToday:" + enrolment + ":1");
	}

	@Test
	void theLockNoticeFallsOnTheLockDay() {
		// Due four days ago with three grace days: the lock is today.
		UUID enrolment = enrolment(List.of(TODAY.minusDays(4)), List.of(false));

		job.run(TODAY);

		assertThat(notices.calls).contains("locked:" + enrolment);
	}

	@Test
	void theAccessEndingNoticeComesSevenDaysBeforeTheLastDay() {
		UUID enrolment = enrolment(List.of(TODAY.plusDays(30)), List.of(true));
		// The last day of access is 27 November in Dhaka; the access ends at the end of that day.
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?",
				Timestamp.from(LmsStanding.endOfDhakaDay(LocalDate.of(2026, 11, 27))), enrolment);

		job.run(TODAY);

		assertThat(notices.calls).contains("accessEnding:" + enrolment);
	}

	@Test
	void noReminderIsSentOnAnOrdinaryDay() {
		enrolment(List.of(TODAY.plusDays(20)), List.of(false));

		job.run(TODAY);

		assertThat(notices.calls).isEmpty();
	}

	@Test
	void theDailyJobDoesNothingWhileTheSwitchIsOff() {
		enrolment(List.of(TODAY), List.of(false));

		job.daily();

		assertThat(notices.calls).isEmpty();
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
		return enrolment;
	}

	/** Records each notice as {@code kind:enrolment[:part]}. */
	static class RecordingNotices implements LmsNotices {

		final List<String> calls = new ArrayList<>();

		@Override
		public void enrolled(UUID enrolmentId) {
			calls.add("enrolled:" + enrolmentId);
		}

		@Override
		public void paymentReceived(UUID paymentId) {
			calls.add("paymentReceived:" + paymentId);
		}

		@Override
		public void instalmentDueSoon(UUID enrolmentId, int seq) {
			calls.add("dueSoon:" + enrolmentId + ":" + seq);
		}

		@Override
		public void instalmentDueToday(UUID enrolmentId, int seq) {
			calls.add("dueToday:" + enrolmentId + ":" + seq);
		}

		@Override
		public void instalmentOverdue(UUID enrolmentId, int seq) {
			calls.add("overdue:" + enrolmentId + ":" + seq);
		}

		@Override
		public void locked(UUID enrolmentId) {
			calls.add("locked:" + enrolmentId);
		}

		@Override
		public void unlocked(UUID enrolmentId) {
			calls.add("unlocked:" + enrolmentId);
		}

		@Override
		public void accessEnding(UUID enrolmentId) {
			calls.add("accessEnding:" + enrolmentId);
		}

		@Override
		public void newItems(UUID courseId, List<UUID> itemIds) {
			calls.add("newItems:" + courseId);
		}

		@Override
		public void questionAsked(UUID questionId) {
			calls.add("questionAsked:" + questionId);
		}

		@Override
		public void questionAnswered(UUID questionId) {
			calls.add("questionAnswered:" + questionId);
		}

		@Override
		public void announcement(UUID announcementId) {
			calls.add("announcement:" + announcementId);
		}

		@Override
		public void courseChangesWaiting(UUID courseId) {
			calls.add("courseChangesWaiting:" + courseId);
		}

		@Override
		public void paymentToReview(UUID paymentId) {
			calls.add("paymentToReview:" + paymentId);
		}

	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(Instant.parse("2026-11-20T06:00:00Z"));
		}

		@Bean
		@Primary
		RecordingNotices recordingNotices() {
			return new RecordingNotices();
		}

	}

}
