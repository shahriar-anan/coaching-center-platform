package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.denied;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.text;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.util.List;
import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;

/**
 * The blog's categories: one flat, optional list. Visitors see the categories that have a published post. The staff list shows
 * all of them with how many posts each holds. Anyone who can edit posts can read the list; adding, renaming and deleting need
 * SITE_NOTICE_PUBLISH (the Master Admin), like publishing. Deleting a category leaves its posts without one.
 */
@Service
public class BlogCategoryService {

	static final String ENTITY = "BLOG_CATEGORY";

	static final int MAX_NAME = 80;

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final PermissionChecker permissions;

	public BlogCategoryService(JdbcTemplate jdbc, AuditRecorder audit, PermissionChecker permissions) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.permissions = permissions;
	}

	/** {@code nameBn} is optional; without it the English name shows in Bangla too. */
	public record CategoryInput(String nameEn, String nameBn) {
	}

	public record Category(UUID id, String nameEn, String nameBn, long postCount) {
	}

	/** The categories that hold at least one published post, A to Z by English name. */
	@Transactional(readOnly = true)
	public List<Category> publicList() {
		return jdbc.query("""
				select c.id, c.name_en, c.name_bn,
				       (select count(*) from blog_posts p where p.category_id = c.id and p.deleted_at is null and p.status = 'PUBLISHED') as n
				from blog_categories c
				where exists (select 1 from blog_posts p where p.category_id = c.id and p.deleted_at is null and p.status = 'PUBLISHED')
				order by lower(c.name_en)
				""", BlogCategoryService::row);
	}

	/** Every category with the number of posts (of any status) in it. */
	@Transactional(readOnly = true)
	public List<Category> staffList() {
		requireEdit();
		return jdbc.query("""
				select c.id, c.name_en, c.name_bn,
				       (select count(*) from blog_posts p where p.category_id = c.id and p.deleted_at is null) as n
				from blog_categories c
				order by lower(c.name_en)
				""", BlogCategoryService::row);
	}

	@Transactional
	public Category create(CategoryInput input) {
		requirePublish();
		String nameEn = text(input == null ? null : input.nameEn(), "nameEn", MAX_NAME, true);
		String nameBn = text(input.nameBn(), "nameBn", MAX_NAME, false);
		UUID id = UUID.randomUUID();
		try {
			jdbc.update("insert into blog_categories (id, name_en, name_bn) values (?, ?, ?)", id, nameEn, nameBn);
		}
		catch (DuplicateKeyException exception) {
			throw validation("nameEn", "A category with this name already exists.");
		}
		audit.record("BLOG_CATEGORY_CREATED", ENTITY, id);
		return find(id);
	}

	@Transactional
	public Category update(UUID id, CategoryInput input) {
		requirePublish();
		find(id);
		String nameEn = text(input == null ? null : input.nameEn(), "nameEn", MAX_NAME, true);
		String nameBn = text(input.nameBn(), "nameBn", MAX_NAME, false);
		try {
			jdbc.update("update blog_categories set name_en = ?, name_bn = ? where id = ?", nameEn, nameBn, id);
		}
		catch (DuplicateKeyException exception) {
			throw validation("nameEn", "A category with this name already exists.");
		}
		audit.record("BLOG_CATEGORY_UPDATED", ENTITY, id);
		return find(id);
	}

	/** Deletes the category; its posts stay, without a category. */
	@Transactional
	public void delete(UUID id) {
		requirePublish();
		find(id);
		jdbc.update("delete from blog_categories where id = ?", id);
		audit.record("BLOG_CATEGORY_DELETED", ENTITY, id);
	}

	/** Throws 400 unless the id is a saved category. Used when a post is saved with one. */
	void requireExists(UUID id) {
		Boolean ok = jdbc.queryForObject("select exists (select 1 from blog_categories where id = ?)", Boolean.class, id);
		if (!Boolean.TRUE.equals(ok)) {
			throw validation("categoryId", "Choose a category from the list.");
		}
	}

	private Category find(UUID id) {
		List<Category> rows = jdbc.query("""
				select c.id, c.name_en, c.name_bn,
				       (select count(*) from blog_posts p where p.category_id = c.id and p.deleted_at is null) as n
				from blog_categories c where c.id = ?
				""", BlogCategoryService::row, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private void requireEdit() {
		if (!permissions.has(Permissions.SITE_NOTICE_EDIT)) {
			throw denied();
		}
	}

	private void requirePublish() {
		if (!permissions.has(Permissions.SITE_NOTICE_PUBLISH)) {
			throw denied();
		}
	}

	private static Category row(java.sql.ResultSet rs, int i) throws java.sql.SQLException {
		return new Category(rs.getObject("id", UUID.class), rs.getString("name_en"), rs.getString("name_bn"), rs.getLong("n"));
	}

}
