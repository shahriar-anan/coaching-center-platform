package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.name;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.notFound;
import static com.coachingcenter.api.lms.staff.LmsStaffSupport.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.coachingcenter.api.lms.LmsCategoryTree;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Course categories (contracts section 3; plan section 11, the course categories page; V113 for the parent). A category may sit under
 * another at any depth, as exam categories do. A category a live or staged draft uses, or one with a live subcategory, cannot be
 * deleted. Deleting is a soft delete, as the table keeps its rows.
 */
@Service
public class LmsCategoryService {

	private static final String VIEW_SQL = """
			select c.id, c.title_en, c.title_bn, c.position, c.parent_id,
			       (select count(*) from lms_courses k where k.category_id = c.id) as course_count,
			       (select count(*) from lms_courses k where k.category_id = c.id and k.status = 'PUBLISHED') as published_course_count
			from lms_categories c
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final LmsCategoryTree tree;

	public LmsCategoryService(JdbcTemplate jdbc, AuditRecorder audit, LmsCategoryTree tree) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.tree = tree;
	}

	/** Every live category, roots first, then by position, with the number of courses in it (all statuses). */
	@Transactional(readOnly = true)
	public List<CategoryView> list() {
		return jdbc.query(VIEW_SQL + " where c.deleted_at is null order by c.parent_id nulls first, c.position, c.title_en",
				LmsCategoryService::row);
	}

	@Transactional
	public CategoryView create(CategoryInput input) {
		String titleEn = titleEn(input);
		String titleBn = titleBn(input);
		UUID parentId = input.parentId();
		if (parentId != null) {
			requireLive(parentId);
		}
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_categories (id, title_en, title_bn, position, parent_id)
				values (?, ?, ?, ?, ?)
				""", id, titleEn, titleBn, nextPosition(parentId, null), parentId);
		audit.record(LmsStaffAudit.CATEGORY_CREATED, LmsStaffAudit.CATEGORY, id);
		return find(id);
	}

	/**
	 * Renames, and moves when {@code parentGiven} is true (the body had a {@code parentId}; null moves it to the top). A move goes to
	 * the end of its new siblings. A parent that is the category itself or one of its subcategories is refused as a cycle.
	 */
	@Transactional
	public CategoryView update(UUID id, CategoryInput input, boolean parentGiven) {
		String titleEn = titleEn(input);
		String titleBn = titleBn(input);
		UUID current = parentOf(id);
		jdbc.update("""
				update lms_categories set title_en = ?, title_bn = ?, updated_at = now()
				where id = ? and deleted_at is null
				""", titleEn, titleBn, id);
		if (parentGiven && !Objects.equals(current, input.parentId())) {
			UUID parentId = input.parentId();
			if (parentId != null) {
				requireLive(parentId);
				if (tree.branch(id).contains(parentId)) {
					throw LmsErrors.refuse("categoryCycle");
				}
			}
			jdbc.update("update lms_categories set parent_id = ?, position = ?, updated_at = now() where id = ?",
					parentId, nextPosition(parentId, id), id);
		}
		audit.record(LmsStaffAudit.CATEGORY_UPDATED, LmsStaffAudit.CATEGORY, id);
		return find(id);
	}

	/** Sets the positions of one sibling group to the order of the ids. An id that is not a live child of that parent is skipped. */
	@Transactional
	public void reorder(UUID parentId, List<UUID> ids) {
		if (ids == null) {
			throw validation("ids", "Send the category ids in order.");
		}
		int position = 0;
		for (UUID id : ids) {
			int changed = jdbc.update("""
					update lms_categories set position = ?, updated_at = now()
					where id = ? and deleted_at is null and parent_id is not distinct from ?
					""", position, id, parentId);
			if (changed > 0) {
				position++;
			}
		}
		audit.record(LmsStaffAudit.CATEGORY_ORDER_CHANGED, LmsStaffAudit.CATEGORY, null);
	}

	/** Soft-deletes a category. Refused while it has a live subcategory, or while a live or staged draft uses it. */
	@Transactional
	public void delete(UUID id) {
		parentOf(id);
		Integer children = jdbc.queryForObject("select count(*) from lms_categories where parent_id = ? and deleted_at is null",
				Integer.class, id);
		if (children != null && children > 0) {
			throw LmsErrors.refuse("categoryHasChildren");
		}
		Integer used = jdbc.queryForObject("""
				select count(*) from lms_courses
				where category_id = ? or staged_draft->>'categoryId' = ?
				""", Integer.class, id, id.toString());
		Integer packaged = jdbc.queryForObject("select count(*) from lms_packages where category_id = ? and deleted_at is null",
				Integer.class, id);
		if ((used != null && used > 0) || (packaged != null && packaged > 0)) {
			throw LmsErrors.refuse("categoryInUse");
		}
		jdbc.update("update lms_categories set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record(LmsStaffAudit.CATEGORY_DELETED, LmsStaffAudit.CATEGORY, id);
	}

	/** The parent of a live category; a missing or deleted category is not found. */
	private UUID parentOf(UUID id) {
		List<UUID> parents = jdbc.query("select parent_id from lms_categories where id = ? and deleted_at is null",
				(rs, rowNum) -> rs.getObject("parent_id", UUID.class), id);
		if (parents.isEmpty()) {
			throw notFound();
		}
		return parents.get(0);
	}

	/** A parent must be a live category, or the save is refused on the field. */
	private void requireLive(UUID parentId) {
		Integer live = jdbc.queryForObject("select count(*) from lms_categories where id = ? and deleted_at is null", Integer.class,
				parentId);
		if (live == null || live == 0) {
			throw validation("parentId", "Choose a category.");
		}
	}

	/** The position after the last sibling under this parent, ignoring the category being moved. */
	private int nextPosition(UUID parentId, UUID ignoreId) {
		Integer next = ignoreId == null
				? jdbc.queryForObject("""
						select coalesce(max(position) + 1, 0) from lms_categories
						where parent_id is not distinct from ? and deleted_at is null
						""", Integer.class, parentId)
				: jdbc.queryForObject("""
						select coalesce(max(position) + 1, 0) from lms_categories
						where parent_id is not distinct from ? and deleted_at is null and id <> ?
						""", Integer.class, parentId, ignoreId);
		return next == null ? 0 : next;
	}

	/** One live category, for the edit page. A missing or deleted category is not found. */
	@Transactional(readOnly = true)
	public CategoryView get(UUID id) {
		return find(id);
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
				rs.getInt("position"), rs.getInt("course_count"), rs.getInt("published_course_count"),
				rs.getObject("parent_id", UUID.class));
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

	/** A category as the staff list and the course editor read it (types.ts {@code LmsCategory}). A top-level one sends {@code parentId: null}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record CategoryView(UUID id, String titleEn, String titleBn, int position, int courseCount,
			int publishedCourseCount, UUID parentId) {
	}

	/** The body of create and update. A null {@code parentId} is a top-level category. */
	public record CategoryInput(String titleEn, String titleBn, UUID parentId) {
	}

	/** The body of the reorder call: the ids of one sibling group (a null {@code parentId} is the top level) in their new order. */
	public record CategoryOrder(UUID parentId, List<UUID> ids) {
	}

}
