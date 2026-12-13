package com.coachingcenter.api.shop.catalog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Categories and "useful for" tags for the staff screens (contracts 3.3). Both are a bilingual list with a position; a category
 * holds one book, a tag any number. The two differ only in their table, their use and their refusal, so one service serves both.
 */
@Service
public class ShopTaxonomyService {

	/** One row of the list. Categories and tags answer the same shape. */
	public record Entry(UUID id, String titleEn, String titleBn, int position, long books) {
	}

	/** What the editor sends. */
	public record TitleInput(String titleEn, String titleBn) {
	}

	/** Which list: the table, the audit name, the refusal when books use it, and the count of live books that use a row ({@code t}). */
	public enum Kind {

		CATEGORY("shop_categories", "SHOP_CATEGORY", "categoryInUse",
				"select count(*) from shop_books b where b.category_id = t.id and b.deleted_at is null"),

		TAG("shop_tags", "SHOP_TAG", "tagInUse",
				"select count(*) from shop_book_tags bt join shop_books b on b.id = bt.book_id where bt.tag_id = t.id and b.deleted_at is null");

		private final String table;

		private final String audit;

		private final String inUseKey;

		private final String usage;

		Kind(String table, String audit, String inUseKey, String usage) {
			this.table = table;
			this.audit = audit;
			this.inUseKey = inUseKey;
			this.usage = usage;
		}

	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	public ShopTaxonomyService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
	}

	@Transactional(readOnly = true)
	public List<Entry> list(Kind kind) {
		access.require(Permissions.SHOP_VIEW);
		return jdbc.query("""
				select t.id, t.title_en, t.title_bn, t.position, (%s) as books
				from %s t where t.deleted_at is null order by t.position, t.title_en
				""".formatted(kind.usage, kind.table), (rs, i) -> entry(rs));
	}

	@Transactional
	public Entry create(Kind kind, TitleInput input) {
		access.require(Permissions.SHOP_EDIT);
		String titleEn = ShopSupport.text(titleEn(input), "titleEn", CatalogSupport.MAX_TITLE, true);
		String titleBn = ShopSupport.text(titleBn(input), "titleBn", CatalogSupport.MAX_TITLE, true);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into %s (id, title_en, title_bn, position)
				values (?, ?, ?, (select coalesce(max(position), 0) + 1 from %s where deleted_at is null))
				""".formatted(kind.table, kind.table), id, titleEn, titleBn);
		audit.record(kind.audit + "_CREATED", kind.audit, id);
		return find(kind, id);
	}

	@Transactional
	public Entry update(Kind kind, UUID id, TitleInput input) {
		access.require(Permissions.SHOP_EDIT);
		lock(kind, id);
		String titleEn = ShopSupport.text(titleEn(input), "titleEn", CatalogSupport.MAX_TITLE, true);
		String titleBn = ShopSupport.text(titleBn(input), "titleBn", CatalogSupport.MAX_TITLE, true);
		jdbc.update("update " + kind.table + " set title_en = ?, title_bn = ?, updated_at = now() where id = ?", titleEn, titleBn, id);
		audit.record(kind.audit + "_UPDATED", kind.audit, id);
		return find(kind, id);
	}

	/** Soft delete. A list row that books still use is refused. */
	@Transactional
	public void delete(Kind kind, UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		lock(kind, id);
		Long used = jdbc.queryForObject("select (" + kind.usage + ") from " + kind.table + " t where t.id = ?", Long.class, id);
		if (used != null && used > 0) {
			throw ShopErrors.refuse(kind.inUseKey);
		}
		jdbc.update("update " + kind.table + " set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record(kind.audit + "_DELETED", kind.audit, id);
	}

	/** Sets the order of the given rows: the first id is position 1, and so on. Rows not given keep their place. */
	@Transactional
	public List<Entry> order(Kind kind, List<UUID> ids) {
		access.require(Permissions.SHOP_EDIT);
		if (ids == null || ids.isEmpty()) {
			throw ShopSupport.validation("ids", "Give the rows in their new order.");
		}
		int position = 1;
		for (UUID id : ids) {
			int changed = jdbc.update("update " + kind.table + " set position = ?, updated_at = now() where id = ? and deleted_at is null",
					position++, id);
			if (changed == 0) {
				throw ShopSupport.notFound();
			}
		}
		audit.record(kind.audit + "_ORDERED", kind.audit, null);
		return list(kind);
	}

	private Entry find(Kind kind, UUID id) {
		List<Entry> rows = jdbc.query("""
				select t.id, t.title_en, t.title_bn, t.position, (%s) as books
				from %s t where t.id = ? and t.deleted_at is null
				""".formatted(kind.usage, kind.table), (rs, i) -> entry(rs), id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private void lock(Kind kind, UUID id) {
		List<UUID> rows = jdbc.queryForList("select id from " + kind.table + " where id = ? and deleted_at is null for update", UUID.class, id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
	}

	private static String titleEn(TitleInput input) {
		return input == null ? null : input.titleEn();
	}

	private static String titleBn(TitleInput input) {
		return input == null ? null : input.titleBn();
	}

	private static Entry entry(ResultSet rs) throws SQLException {
		return new Entry(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"), rs.getInt("position"),
				rs.getLong("books"));
	}

}
