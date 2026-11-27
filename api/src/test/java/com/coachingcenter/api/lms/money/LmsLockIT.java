package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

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

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * The lock is worked out, never stored (plan section 6, rule 4): it falls on the day after the due day plus the course's grace days,
 * counted in Dhaka days, and a payment opens the enrolment again at once.
 */
@SpringBootTest
@Transactional
@Import(LmsLockIT.ClockConfig.class)
class LmsLockIT extends PostgresIntegrationTest {

	private static final LocalDate DUE = LocalDate.of(2026, 11, 20);

	private static final BigDecimal PART = new BigDecimal("1980");

	@Autowired
	private LmsEnrolmentReader enrolments;

	@Autowired
	private DhakaClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID course;

	private UUID student;

	private UUID enrolment;

	@BeforeEach
	void setUp() {
		clock.set(Instant.parse("2026-11-20T06:00:00Z"));
		UUID creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		UUID category = LmsTestData.category(jdbc, "Law", "আইন");
		course = LmsTestData.course(jdbc, creator,
				LmsTestData.draft("Evidence", new BigDecimal("5400"), 3, category, List.of()), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, creator, PART.add(PART),
				List.of(new LmsTestData.Part(PART, DUE), new LmsTestData.Part(PART, DUE.plusDays(30))));
	}

	@Test
	void theLockFallsOnTheDueDayPlusTheGraceDaysAndOne() {
		assertThat(standing().locksOn()).isEqualTo(DUE.plusDays(4));
	}

	@Test
	void insideTheGraceDaysTheEnrolmentIsOverdueAndStillOpen() {
		atDhaka(DUE.plusDays(3), 12);

		LmsEnrolmentStatus status = standing().status();

		assertThat(status).isEqualTo(LmsEnrolmentStatus.OVERDUE);
		assertThat(LmsStanding.opensPaidItems(status)).isTrue();
	}

	@Test
	void theLockStartsAtMidnightInDhaka() {
		// 23:59:59 in Dhaka on the last grace day is still open; the next second, midnight in Dhaka, is locked.
		clock.set(Instant.parse("2026-11-23T17:59:59Z"));
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.OVERDUE);

		clock.set(Instant.parse("2026-11-23T18:00:00Z"));
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.LOCKED);
		assertThat(LmsStanding.opensPaidItems(LmsEnrolmentStatus.LOCKED)).isFalse();
	}

	@Test
	void aPaymentOpensALockedEnrolmentAtOnce() {
		atDhaka(DUE.plusDays(4), 9);
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.LOCKED);

		LmsTestData.payment(jdbc, enrolment, PART, DUE.plusDays(4), false, null);

		assertThat(standing().status()).isNotEqualTo(LmsEnrolmentStatus.LOCKED);
		assertThat(standing().paid()).isEqualByComparingTo(PART);
	}

	@Test
	void dueSoonAndDueTodayAreShownBeforeAnyLock() {
		atDhaka(DUE.minusDays(3), 12);
		assertThat(standing().instalments().get(0).state().name()).isEqualTo("DUE_SOON");

		atDhaka(DUE, 12);
		assertThat(standing().instalments().get(0).state().name()).isEqualTo("DUE");
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.DUE_SOON);
	}

	@Test
	void aRevokedOrEndedEnrolmentIsNotOpen() {
		jdbc.update("update lms_enrolments set revoked_at = now() where id = ?", enrolment);
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.REVOKED);
	}

	@Test
	void anEnrolmentPastItsAccessEndIsEnded() {
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?",
				Timestamp.from(Instant.parse("2026-11-19T00:00:00Z")), enrolment);
		assertThat(standing().status()).isEqualTo(LmsEnrolmentStatus.ENDED);
	}

	/** The standing of the enrolment, read now (by id, so a revoked one reads too). */
	private LmsStanding.Standing standing() {
		LmsEnrolmentReader.Enrolment own = enrolments.byId(enrolment).orElseThrow();
		return enrolments.standingOf(own);
	}

	/** Sets the clock to a Dhaka day and hour (Dhaka is UTC+6). */
	private void atDhaka(LocalDate day, int hour) {
		clock.set(day.atTime(hour, 0).toInstant(java.time.ZoneOffset.ofHours(6)));
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		DhakaClock dhakaClock() {
			return new DhakaClock(Instant.parse("2026-11-20T06:00:00Z"));
		}

	}

	/**
	 * A test clock that honours its zone: {@code withZone} keeps the time and changes the zone, so the Dhaka day of an instant is right
	 * (the shared {@code MutableClock} ignores the zone, which is not enough for the midnight rule).
	 */
	static final class DhakaClock extends Clock {

		private final AtomicReference<Instant> now;

		private final ZoneId zone;

		DhakaClock(Instant start) {
			this(new AtomicReference<>(start), ZoneOffset.UTC);
		}

		private DhakaClock(AtomicReference<Instant> now, ZoneId zone) {
			this.now = now;
			this.zone = zone;
		}

		void set(Instant instant) {
			now.set(instant);
		}

		@Override
		public ZoneId getZone() {
			return zone;
		}

		@Override
		public Clock withZone(ZoneId other) {
			return new DhakaClock(now, other);
		}

		@Override
		public Instant instant() {
			return now.get();
		}

	}

}
