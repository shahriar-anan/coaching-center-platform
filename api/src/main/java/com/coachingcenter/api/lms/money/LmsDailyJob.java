package com.coachingcenter.api.lms.money;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsInstalmentState;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;
import com.coachingcenter.api.lms.LmsSwitch;

/**
 * The course job at 00:05 Dhaka (plan section 6, rule 4 and section 12): for every live enrolment, the exam grants are brought into line
 * with the day's standing, and the reminders due on this day are sent. Each reminder is sent on its exact day only (three days before
 * the due day, the due day, the day after it, the lock day, seven days before the access ends), so one part gets each once from this
 * job; the notices area keys them by part as well.
 */
@Component
class LmsDailyJob {

	private static final Logger log = LoggerFactory.getLogger(LmsDailyJob.class);

	private static final int DUE_SOON_DAYS = 3;

	private static final int ACCESS_ENDING_DAYS = 7;

	private final JdbcTemplate jdbc;

	private final LmsEnrolmentReader enrolments;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final LmsSwitch lmsSwitch;

	private final Clock clock;

	LmsDailyJob(JdbcTemplate jdbc, LmsEnrolmentReader enrolments, LmsExamGrants examGrants, LmsNotices notices,
			LmsSwitch lmsSwitch, Clock clock) {
		this.jdbc = jdbc;
		this.enrolments = enrolments;
		this.examGrants = examGrants;
		this.notices = notices;
		this.lmsSwitch = lmsSwitch;
		this.clock = clock;
	}

	@Scheduled(cron = "0 5 0 * * *", zone = "Asia/Dhaka")
	public void daily() {
		if (!lmsSwitch.isEnabled()) {
			return;
		}
		run(LmsStanding.dhakaToday(clock));
	}

	/** One pass for the Dhaka day {@code today}. A failure on one enrolment is logged and the pass goes on. */
	void run(LocalDate today) {
		List<UUID> live = jdbc.queryForList("select id from lms_enrolments where revoked_at is null order by id", UUID.class);
		for (UUID enrolmentId : live) {
			try {
				examGrants.sync(enrolmentId);
				remind(enrolmentId, today);
			}
			catch (RuntimeException exception) {
				log.warn("course daily job failed enrolment={} error={}", enrolmentId, exception.getClass().getSimpleName());
			}
		}
	}

	private void remind(UUID enrolmentId, LocalDate today) {
		Optional<LmsEnrolmentReader.Enrolment> found = enrolments.byId(enrolmentId);
		if (found.isEmpty()) {
			return;
		}
		LmsStanding.Standing standing = enrolments.standingOf(found.get());
		for (LmsStanding.InstalmentView part : standing.instalments()) {
			if (part.state() == LmsInstalmentState.PAID) {
				continue;
			}
			long days = LmsStanding.daysBetween(today, part.dueOn());
			if (days == DUE_SOON_DAYS) {
				notices.instalmentDueSoon(enrolmentId, part.seq());
			}
			else if (days == 0) {
				notices.instalmentDueToday(enrolmentId, part.seq());
			}
			else if (days == -1) {
				notices.instalmentOverdue(enrolmentId, part.seq());
			}
		}
		if (today.equals(standing.locksOn())) {
			notices.locked(enrolmentId);
		}
		Instant endsAt = found.get().accessEndsAt();
		if (endsAt != null && LmsStanding.daysBetween(today, LmsStanding.dhakaDay(endsAt.minusSeconds(1))) == ACCESS_ENDING_DAYS) {
			notices.accessEnding(enrolmentId);
		}
	}

}
