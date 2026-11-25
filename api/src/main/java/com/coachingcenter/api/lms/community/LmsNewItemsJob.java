package com.coachingcenter.api.lms.community;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.lms.LmsSwitch;

/**
 * The hourly job for the new-class notices (plan section 12). It looks at the items that became visible since its last run (the later of
 * an item's available-from and first-live times), and tells each enrolled student of the course once a Dhaka day, through
 * {@link LmsNoticeWriter#newItems}. The first run only records the time, so switching the feature on does not announce old classes.
 * Does nothing while the course switch is off.
 */
@Component
public class LmsNewItemsJob {

	static final String JOB = "NEW_ITEMS";

	private static final Logger log = LoggerFactory.getLogger(LmsNewItemsJob.class);

	/** Items visible in the window (after the last run, up to now). Removed items and unpublished courses are left out. */
	private static final String OPENED_SQL = """
			select i.id, i.course_id from lms_items i join lms_courses c on c.id = i.course_id
			where i.removed_at is null and c.status = 'PUBLISHED'
			  and greatest(coalesce(i.available_from, i.first_live_at), coalesce(i.first_live_at, i.available_from)) > ?
			  and greatest(coalesce(i.available_from, i.first_live_at), coalesce(i.first_live_at, i.available_from)) <= ?
			order by i.course_id, i.id
			""";

	private final JdbcTemplate jdbc;

	private final LmsSwitch lmsSwitch;

	private final LmsNoticeWriter notices;

	private final Clock clock;

	public LmsNewItemsJob(JdbcTemplate jdbc, LmsSwitch lmsSwitch, LmsNoticeWriter notices, Clock clock) {
		this.jdbc = jdbc;
		this.lmsSwitch = lmsSwitch;
		this.notices = notices;
		this.clock = clock;
	}

	@Scheduled(cron = "0 0 * * * *", zone = "Asia/Dhaka")
	public void runHourly() {
		if (lmsSwitch.isEnabled()) {
			run();
		}
	}

	/**
	 * One run: the new-class notices for the window since the last run. A course that fails is logged and the others go on; the run time is
	 * recorded at the end, so a failed course is looked at again on the next run (its notices are keyed by day, so nothing repeats).
	 * Returns how many courses had new classes.
	 */
	public int run() {
		Instant now = clock.instant();
		List<Timestamp> marks = jdbc.queryForList("select ran_at from lms_job_runs where job = ?", Timestamp.class, JOB);
		Instant last = marks.isEmpty() ? now : marks.get(0).toInstant();
		Map<UUID, List<UUID>> byCourse = new LinkedHashMap<>();
		for (Map<String, Object> row : jdbc.queryForList(OPENED_SQL, Timestamp.from(last), Timestamp.from(now))) {
			byCourse.computeIfAbsent((UUID) row.get("course_id"), key -> new ArrayList<>()).add((UUID) row.get("id"));
		}
		int courses = 0;
		for (Map.Entry<UUID, List<UUID>> entry : byCourse.entrySet()) {
			try {
				notices.newItems(entry.getKey(), entry.getValue());
				courses++;
			}
			catch (RuntimeException exception) {
				log.warn("new-class notices failed course={} error={}", entry.getKey(), exception.getClass().getSimpleName());
			}
		}
		jdbc.update("insert into lms_job_runs (job, ran_at) values (?, ?) on conflict (job) do update set ran_at = excluded.ran_at", JOB,
				Timestamp.from(now));
		return courses;
	}

}
