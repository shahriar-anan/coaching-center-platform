package com.coachingcenter.api.lms.staff;

import java.sql.Timestamp;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsSectionDraft;

/**
 * Keeps {@code lms_items}, the index of every item that was ever live (plan section 9). On a publish every live item is upserted, the
 * first-live time is kept, and an item the live version no longer has gets {@code removed_at}. Its progress, questions and grants keep
 * pointing at it.
 */
@Component
public class LmsItemIndex {

	private final JdbcTemplate jdbc;

	public LmsItemIndex(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** Rewrites the index of a course from its live draft. */
	public void rewrite(UUID courseId, LmsCourseDraft live) {
		Set<UUID> liveIds = new HashSet<>();
		for (LmsSectionDraft section : live.sections()) {
			for (LmsItemDraft item : section.items()) {
				liveIds.add(item.id());
				upsert(courseId, section.id(), item);
			}
		}
		List<UUID> indexed = jdbc.queryForList("select id from lms_items where course_id = ? and removed_at is null", UUID.class,
				courseId);
		for (UUID id : indexed) {
			if (!liveIds.contains(id)) {
				jdbc.update("update lms_items set removed_at = now() where id = ?", id);
			}
		}
	}

	private void upsert(UUID courseId, UUID sectionId, LmsItemDraft item) {
		LmsExamRef exam = item.exam();
		boolean package_ = exam != null && "PACKAGE".equals(exam.scope());
		UUID examId = exam != null && !package_ ? exam.id() : null;
		UUID moduleId = exam != null && package_ ? exam.id() : null;
		jdbc.update("""
				insert into lms_items (id, course_id, section_id, kind, free, available_from, duration_minutes, exam_id, module_id,
				                       first_live_at, removed_at)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, now(), null)
				on conflict (id) do update set
				    course_id = excluded.course_id,
				    section_id = excluded.section_id,
				    kind = excluded.kind,
				    free = excluded.free,
				    available_from = excluded.available_from,
				    duration_minutes = excluded.duration_minutes,
				    exam_id = excluded.exam_id,
				    module_id = excluded.module_id,
				    removed_at = null
				""", item.id(), courseId, sectionId, item.kind().name(), item.free(),
				item.availableFrom() == null ? null : Timestamp.from(item.availableFrom()), item.durationMinutes(), examId, moduleId);
	}

}
