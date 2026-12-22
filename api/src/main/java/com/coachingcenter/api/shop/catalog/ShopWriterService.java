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
import com.coachingcenter.api.shop.ShopSearchText;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Writers (bilingual names and an optional note) and the publisher names in use, for the staff screens. A writer rename refreshes the
 * search text of the writer's books, so the search finds the new name at once (contracts 3.3 and 6).
 */
@Service
public class ShopWriterService {

	static final String ENTITY = "SHOP_WRITER";

	/** One writer as the staff screens show it. {@code books} counts the live books the writer is on. */
	public record Writer(UUID id, String nameEn, String nameBn, String aboutEn, String aboutBn, long books) {
	}

	/** What the editor sends. */
	public record WriterInput(String nameEn, String nameBn, String aboutEn, String aboutBn) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopSearchText searchText;

	public ShopWriterService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopSearchText searchText) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.searchText = searchText;
	}

	/** Writers whose name contains {@code query} in either language, by English name. */
	@Transactional(readOnly = true)
	public List<Writer> list(String query) {
		access.require(Permissions.SHOP_VIEW);
		String pattern = CatalogSupport.like(query);
		return jdbc.query("""
				select w.id, w.name_en, w.name_bn, w.about_en, w.about_bn,
				       (select count(*) from shop_book_writers bw join shop_books b on b.id = bw.book_id
				         where bw.writer_id = w.id and b.deleted_at is null) as books
				from shop_writers w
				where w.deleted_at is null and (?::text is null or lower(w.name_en) like ? escape '\\' or lower(w.name_bn) like ? escape '\\')
				order by w.name_en
				""", (rs, i) -> writer(rs), pattern, pattern, pattern);
	}

	@Transactional
	public Writer create(WriterInput input) {
		access.require(Permissions.SHOP_EDIT);
		Clean clean = clean(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_writers (id, name_en, name_bn, about_en, about_bn) values (?, ?, ?, ?, ?)
				""", id, clean.nameEn(), clean.nameBn(), clean.aboutEn(), clean.aboutBn());
		audit.record("SHOP_WRITER_CREATED", ENTITY, id);
		return find(id);
	}

	/** Saves the names and the note. Every live book of the writer gets its search text rebuilt. */
	@Transactional
	public Writer update(UUID id, WriterInput input) {
		access.require(Permissions.SHOP_EDIT);
		lock(id);
		Clean clean = clean(input);
		jdbc.update("""
				update shop_writers set name_en = ?, name_bn = ?, about_en = ?, about_bn = ?, updated_at = now() where id = ?
				""", clean.nameEn(), clean.nameBn(), clean.aboutEn(), clean.aboutBn(), id);
		for (UUID bookId : jdbc.queryForList("""
				select bw.book_id from shop_book_writers bw join shop_books b on b.id = bw.book_id
				where bw.writer_id = ? and b.deleted_at is null
				""", UUID.class, id)) {
			searchText.refresh(bookId);
		}
		audit.record("SHOP_WRITER_UPDATED", ENTITY, id);
		return find(id);
	}

	/** Soft delete. A writer that a live book still names is refused. */
	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		lock(id);
		Long used = jdbc.queryForObject("""
				select count(*) from shop_book_writers bw join shop_books b on b.id = bw.book_id
				where bw.writer_id = ? and b.deleted_at is null
				""", Long.class, id);
		if (used != null && used > 0) {
			throw ShopErrors.refuse("writerInUse");
		}
		jdbc.update("update shop_writers set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record("SHOP_WRITER_DELETED", ENTITY, id);
	}

	/** The publisher names that live books use, for suggestions. */
	@Transactional(readOnly = true)
	public List<String> publishers(String query) {
		access.require(Permissions.SHOP_VIEW);
		String pattern = CatalogSupport.like(query);
		return jdbc.queryForList("""
				select distinct publisher from shop_books
				where deleted_at is null and publisher is not null and (?::text is null or lower(publisher) like ? escape '\\')
				order by publisher limit 50
				""", String.class, pattern, pattern);
	}

	private record Clean(String nameEn, String nameBn, String aboutEn, String aboutBn) {
	}

	private Clean clean(WriterInput input) {
		if (input == null) {
			throw ShopSupport.validation("nameEn", "This is required.");
		}
		// One name is enough: a blank one takes the other language's name.
		String nameEn = ShopSupport.text(input.nameEn(), "nameEn", CatalogSupport.MAX_TITLE, false);
		String nameBn = ShopSupport.text(input.nameBn(), "nameBn", CatalogSupport.MAX_TITLE, false);
		if (nameEn == null && nameBn == null) {
			throw ShopErrors.refuse("writerNameMissing");
		}
		return new Clean(nameEn == null ? nameBn : nameEn, nameBn == null ? nameEn : nameBn,
				ShopSupport.text(input.aboutEn(), "aboutEn", CatalogSupport.MAX_ABOUT, false),
				ShopSupport.text(input.aboutBn(), "aboutBn", CatalogSupport.MAX_ABOUT, false));
	}

	private void lock(UUID id) {
		List<UUID> rows = jdbc.queryForList("select id from shop_writers where id = ? and deleted_at is null for update", UUID.class, id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
	}

	private Writer find(UUID id) {
		List<Writer> rows = jdbc.query("""
				select w.id, w.name_en, w.name_bn, w.about_en, w.about_bn,
				       (select count(*) from shop_book_writers bw join shop_books b on b.id = bw.book_id
				         where bw.writer_id = w.id and b.deleted_at is null) as books
				from shop_writers w where w.id = ? and w.deleted_at is null
				""", (rs, i) -> writer(rs), id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private static Writer writer(ResultSet rs) throws SQLException {
		return new Writer(rs.getObject("id", UUID.class), rs.getString("name_en"), rs.getString("name_bn"), rs.getString("about_en"),
				rs.getString("about_bn"), rs.getLong("books"));
	}

}
