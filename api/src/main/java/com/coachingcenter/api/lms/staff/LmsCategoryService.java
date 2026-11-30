package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.name;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Course categories (contracts section 3; plan section 11, the course categories page). A category a live or staged draft uses cannot
 * be deleted. Deleting is a soft delete, as the table keeps its rows.
 */
@Service
public class LmsCategoryService {

	private static final String VIEW_SQL = """
			select c.id, c.title_en, c.title_bn, c.position,
			       (select count(*) from lms_courses k where k.category_id = c.id) as course_count
			from lms_categories c
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	public LmsCategoryService(JdbcTemplate jdbc, AuditRecorder audit) {
		this.jdbc = jdbc;
		this.audit = audit;
	}

	/** Every category in position order, with the number of courses in it (all statuses). */
	@Transactional(readOnly = true)
	public List<CategoryView> list() {
		return jdbc.query(VIEW_SQL + " where c.deleted_at is null order by c.position, c.title_en", LmsCategoryService::row);
	}

	@Transactional
	public CategoryView create(CategoryInput input) {
		String titleEn = titleEn(input);
		String titleBn = titleBn(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_categories (id, title_en, title_bn, position)
				values (?, ?, ?, (select coalesce(max(position) + 1, 0) from lms_categories where deleted_at is null))
				""", id, titleEn, titleBn);
		audit.record(LmsStaffAudit.CATEGORY_CREATED, LmsStaffAudit.CATEGORY, id);
		return find(id);
	}

	@Transactional
	public CategoryView update(UUID id, CategoryInput input) {
		String titleEn = titleEn(input);
		String titleBn = titleBn(input);
		int changed = jdbc.update("""
				update lms_categories set title_en = ?, title_bn = ?, updated_at = now()
				where id = ? and deleted_at is null
				""", titleEn, titleBn, id);
		if (changed == 0) {
			throw notFound();
		}
		audit.record(LmsStaffAudit.CATEGORY_UPDATED, LmsStaffAudit.CATEGORY, id);
		return find(id);
	}

	/** Sets the positions to the order of the ids. An id that is not a live category is skipped, as the preview does. */
	@Transactional
	public void reorder(List<UUID> ids) {
		if (ids == null) {
			throw LmsStaffSupport.validation("ids", "Send the category ids in order.");
		}
		for (int position = 0; position < ids.size(); position++) {
			jdbc.update("update lms_categories set position = ?, updated_at = now() where id = ? and deleted_at is null",
					position, ids.get(position));
		}
		audit.record(LmsStaffAudit.CATEGORY_ORDER_CHANGED, LmsStaffAudit.CATEGORY, null);
	}

	/** Soft-deletes a category. Refused while a live or staged draft uses it. */
	@Transactional
	public void delete(UUID id) {
		Integer live = jdbc.queryForObject("select count(*) from lms_categories where id = ? and deleted_at is null", Integer.class, id);
		if (live == null || live == 0) {
			throw notFound();
		}
		Integer used = jdbc.queryForObject("""
				select count(*) from lms_courses
				where category_id = ? or staged_draft->>'categoryId' = ?
				""", Integer.class, id, id.toString());
		if (used != null && used > 0) {
			throw LmsErrors.refuse("categoryInUse");
		}
		jdbc.update("update lms_categories set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record(LmsStaffAudit.CATEGORY_DELETED, LmsStaffAudit.CATEGORY, id);
	}

	private CategoryView find(UUID id) {
		List<CategoryView> rows = jdbc.query(VIEW_SQL + " where c.id = ? and c.deleted_at is null", LmsCategoryService::row, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private static CategoryView row(ResultSet rs, int rowNum) throws SQLException {
		return new CategoryView(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getInt("position"), rs.getInt("course_count"));
	}

	/** A title is required: a blank one refuses the save with the preview's message. */
	private static String titleEn(CategoryInput input) {
		String value = name(input == null ? null : input.titleEn(), "titleEn");
		if (value == null) {
			throw LmsErrors.refuse("titleRequired");
		}
		return value;
	}

	private static String titleBn(CategoryInput input) {
		String value = name(input == null ? null : input.titleBn(), "titleBn");
		if (value == null) {
			throw LmsErrors.refuse("titleRequired");
		}
		return value;
	}

	/** A category as the staff list and the course editor read it (types.ts {@code LmsCategory}). */
	public record CategoryView(UUID id, String titleEn, String titleBn, int position, int courseCount) {
	}

	/** The body of create and update. */
	public record CategoryInput(String titleEn, String titleBn) {
	}

	/** The body of the reorder call: the category ids in their new order. */
	public record CategoryOrder(List<UUID> ids) {
	}

}
