package com.coachingcenter.api.lms.learn;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;

/**
 * The staff watch report of a course (plan section 11): per non-exam item, how many of the live enrolments opened it and how many
 * finished it. An Instructor sees the report only for a course they teach (contracts section 4).
 */
@Service
public class LearnWatchService {

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	public LearnWatchService(JdbcTemplate jdbc, LmsDrafts drafts) {
		this.jdbc = jdbc;
		this.drafts = drafts;
	}

	@Transactional(readOnly = true)
	public List<LearnViews.WatchRow> report(UUID courseId, CurrentActor actor) {
		LmsCourseDraft draft = drafts.liveCourse(courseId);
		if (actor.role() == Role.INSTRUCTOR && !teaches(actor.userId(), draft)) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
		Map<UUID, long[]> counts = new HashMap<>();
		jdbc.query("""
				select p.item_id, p.done, p.last_opened_at from lms_progress p
				join lms_enrolments e on e.student_id = p.student_id and e.course_id = p.course_id and e.revoked_at is null
				where p.course_id = ?
				""", (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
					long[] count = counts.computeIfAbsent(rs.getObject("item_id", UUID.class), id -> new long[2]);
					if (rs.getTimestamp("last_opened_at") != null) {
						count[0]++;
					}
					if (rs.getBoolean("done")) {
						count[1]++;
					}
				}, courseId);
		List<LearnViews.WatchRow> out = new ArrayList<>();
		for (LmsItemDraft item : LearnCourseReader.flatItems(draft)) {
			if (item.kind() == LmsItemKind.EXAM) {
				continue;
			}
			long[] count = counts.getOrDefault(item.id(), new long[2]);
			out.add(new LearnViews.WatchRow(item.id(), item.titleEn(), item.titleBn(), count[0], count[1]));
		}
		return out;
	}

	/** Whether the user is linked to one of the course's instructors. */
	private boolean teaches(UUID userId, LmsCourseDraft draft) {
		for (UUID instructorId : draft.instructorIds()) {
			Long linked = jdbc.queryForObject("select count(*) from lms_instructors where id = ? and user_id = ?", Long.class,
					instructorId, userId);
			if (linked != null && linked > 0) {
				return true;
			}
		}
		return false;
	}

}
