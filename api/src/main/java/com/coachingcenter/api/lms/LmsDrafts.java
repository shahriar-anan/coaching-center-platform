package com.coachingcenter.api.lms;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

import tools.jackson.databind.ObjectMapper;

/**
 * Reads and writes the live and staged drafts of a course (JSONB in {@code lms_courses}). The columns beside the drafts that the lists
 * read (titles, category, price, popular, status) are the course area's to write; this class only moves the documents.
 */
@Service
public class LmsDrafts {

	private final JdbcTemplate jdbc;

	private final ObjectMapper json;

	public LmsDrafts(JdbcTemplate jdbc, ObjectMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	/** The live draft of a course, or 404 when there is no such course. */
	@Transactional(readOnly = true)
	public LmsCourseDraft liveCourse(UUID courseId) {
		return liveOptional(courseId).orElseThrow(LmsDrafts::notFound);
	}

	@Transactional(readOnly = true)
	public Optional<LmsCourseDraft> liveOptional(UUID courseId) {
		return read("select live_draft from lms_courses where id = ?", courseId);
	}

	/** The staged revision of a course, when one is waiting (plan section 9). */
	@Transactional(readOnly = true)
	public Optional<LmsCourseDraft> staged(UUID courseId) {
		return read("select staged_draft from lms_courses where id = ?", courseId);
	}

	/** Every item of the live draft, in section and item order. */
	@Transactional(readOnly = true)
	public List<LmsItemDraft> liveItems(UUID courseId) {
		List<LmsItemDraft> items = new ArrayList<>();
		for (LmsSectionDraft section : liveCourse(courseId).sections()) {
			items.addAll(section.items());
		}
		return items;
	}

	/**
	 * The live item with this id, in any course that is not a draft (a published or archived course), with its section and course. Empty
	 * for an item that is not in a live draft (never published, or removed since).
	 */
	@Transactional(readOnly = true)
	public Optional<LiveItem> findLiveItem(UUID itemId) {
		List<Map<String, Object>> rows = jdbc.queryForList(
				"select id, live_draft::text as draft from lms_courses where status <> 'DRAFT' and live_draft::text like ?",
				"%" + itemId + "%");
		for (Map<String, Object> row : rows) {
			LmsCourseDraft draft = parse((String) row.get("draft"));
			for (LmsSectionDraft section : draft.sections()) {
				for (LmsItemDraft item : section.items()) {
					if (item.id().equals(itemId)) {
						return Optional.of(new LiveItem((UUID) row.get("id"), section.id(), item));
					}
				}
			}
		}
		return Optional.empty();
	}

	/** Saves the live draft as a whole document. The course area also updates the list columns in the same transaction. */
	@Transactional
	public void writeLive(UUID courseId, LmsCourseDraft draft) {
		update("update lms_courses set live_draft = cast(? as jsonb), updated_at = now() where id = ?", draft, courseId);
	}

	/** Saves the staged revision. */
	@Transactional
	public void writeStaged(UUID courseId, LmsCourseDraft draft) {
		update("update lms_courses set staged_draft = cast(? as jsonb), updated_at = now() where id = ?", draft, courseId);
	}

	/** Drops the staged revision (a discard, or a publish that took it). */
	@Transactional
	public void clearStaged(UUID courseId) {
		jdbc.update("update lms_courses set staged_draft = null, updated_at = now() where id = ?", courseId);
	}

	private Optional<LmsCourseDraft> read(String sql, UUID courseId) {
		List<String> rows = jdbc.query(sql, (rs, rowNum) -> rs.getString(1), courseId);
		if (rows.isEmpty() || rows.get(0) == null) {
			return Optional.empty();
		}
		return Optional.of(parse(rows.get(0)));
	}

	private LmsCourseDraft parse(String text) {
		return json.readValue(text, LmsCourseDraft.class);
	}

	private void update(String sql, LmsCourseDraft draft, UUID courseId) {
		int changed = jdbc.update(sql, json.writeValueAsString(draft), courseId);
		if (changed == 0) {
			throw notFound();
		}
	}

	private static ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/** An item of a live draft, with where it sits. */
	public record LiveItem(UUID courseId, UUID sectionId, LmsItemDraft item) {
	}

}
