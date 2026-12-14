package com.coachingcenter.api.exams;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The nightly clean-up of old notifications. An unread row is never removed.
 *
 * <ul>
 * <li>A student notice goes six months after it was read.</li>
 * <li>A staff notification goes six months after it was read; a finished task goes three months after it was finished. An open
 * task stays, read or not.</li>
 * </ul>
 *
 * <p>
 * Some student notices stay for good. The unique key of a row is what stops a job writing it again, so a notice a job could
 * still repeat is kept: offline fee reminders (one per due, however long it stays unpaid) and any notice about an exam whose
 * window is still open. Announcement notices are kept because the staff list counts them, and written results because a
 * later result is labelled "updated" by finding the earlier one.
 */
@Component
public class NoticeCleanupJob {

	private static final Logger log = LoggerFactory.getLogger(NoticeCleanupJob.class);

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final int READ_MONTHS = 6;

	private static final int DONE_MONTHS = 3;

	private static final String STUDENT = """
			delete from student_notices n
			where n.read_at < ?
			  and n.announcement_id is null
			  and n.kind not in ('WRITTEN_RESULT', 'OFFLINE_FEE_DUE_SOON', 'OFFLINE_FEE_DUE_TODAY', 'OFFLINE_FEE_OVERDUE')
			  and not exists (select 1 from live_exams e where e.id = n.exam_id and e.ends_at > ?)
			""";

	private static final String STAFF = """
			delete from staff_notifications
			where done_at < ? or (task_key is null and read_at < ?)
			""";

	private final JdbcTemplate jdbc;

	private final Clock clock;

	@Value("${app.exam-jobs.scheduled:true}")
	private boolean scheduled = true;

	NoticeCleanupJob(JdbcTemplate jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	@Scheduled(cron = "0 40 3 * * *", zone = "Asia/Dhaka")
	@Transactional
	public void nightly() {
		if (scheduled) {
			run();
		}
	}

	/** One pass. Returns how many rows were removed. */
	@Transactional
	public int run() {
		Instant now = clock.instant();
		ZonedDateTime today = now.atZone(DHAKA);
		Timestamp readBefore = Timestamp.from(today.minusMonths(READ_MONTHS).toInstant());
		Timestamp doneBefore = Timestamp.from(today.minusMonths(DONE_MONTHS).toInstant());
		int students = jdbc.update(STUDENT, readBefore, Timestamp.from(now));
		int staff = jdbc.update(STAFF, doneBefore, readBefore);
		if (students + staff > 0) {
			log.info("notification clean-up removed studentNotices={} staffNotifications={}", students, staff);
		}
		return students + staff;
	}

}
