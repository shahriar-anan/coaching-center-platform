package com.coachingcenter.api.shop.catalog;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.files.ExamImageStorage;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopFiles;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.BookRaw;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBook;

/**
 * A book's cover, its gallery pictures and its Look-inside PDF (contracts 3.3). The files go through {@link ShopFiles}: a replaced or
 * removed file is deleted after the commit. Staff reads serve drafts too.
 */
@Service
public class ShopBookFileService {

	/** A stored picture: its id, file and type. */
	private record Picture(UUID id, String storedName, String contentType) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopFiles files;

	private final ShopBookService books;

	private final ShopBookQueries queries;

	public ShopBookFileService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopFiles files, ShopBookService books,
			ShopBookQueries queries) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.files = files;
		this.books = books;
		this.queries = queries;
	}

	@Transactional
	public StaffBook setCover(UUID id, MultipartFile file) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw row = books.locked(id);
		ExamImageStorage.StoredExamImage stored = files.storeImage(file, "file", row.coverStoredName());
		jdbc.update("""
				update shop_books set cover_stored_name = ?, cover_content_type = ?, cover_byte_size = ?, updated_by = ?,
				    updated_at = now() where id = ?
				""", stored.storedFileName(), stored.contentType(), stored.byteSize(), ShopSupport.actorId(), id);
		audit.record("SHOP_BOOK_COVER_CHANGED", ShopBookService.ENTITY, id);
		return queries.book(id);
	}

	@Transactional
	public StaffBook removeCover(UUID id) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw row = books.locked(id);
		if (row.coverStoredName() != null) {
			jdbc.update("""
					update shop_books set cover_stored_name = null, cover_content_type = null, cover_byte_size = null, updated_by = ?,
					    updated_at = now() where id = ?
					""", ShopSupport.actorId(), id);
			files.remove(row.coverStoredName());
			audit.record("SHOP_BOOK_COVER_CHANGED", ShopBookService.ENTITY, id);
		}
		return queries.book(id);
	}

	/** The cover of a live book, drafts included. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> cover(UUID id) {
		access.require(Permissions.SHOP_VIEW);
		List<Picture> rows = jdbc.query("""
				select id, cover_stored_name, cover_content_type from shop_books where id = ? and deleted_at is null
				""", (rs, i) -> new Picture(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3)), id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return files.image(rows.get(0).storedName(), rows.get(0).contentType(), false);
	}

	@Transactional
	public StaffBook addImage(UUID id, MultipartFile file) {
		access.require(Permissions.SHOP_EDIT);
		books.locked(id);
		Integer count = jdbc.queryForObject("select count(*) from shop_book_images where book_id = ?", Integer.class, id);
		if (count != null && count >= CatalogSupport.MAX_IMAGES) {
			throw ShopSupport.validation("file", "Use at most " + CatalogSupport.MAX_IMAGES + " pictures for one book.");
		}
		ExamImageStorage.StoredExamImage stored = files.storeImage(file, "file", null);
		Integer position = jdbc.queryForObject(
				"select coalesce(max(position), -1) + 1 from shop_book_images where book_id = ?", Integer.class, id);
		jdbc.update("""
				insert into shop_book_images (id, book_id, stored_name, content_type, byte_size, position) values (?, ?, ?, ?, ?, ?)
				""", UUID.randomUUID(), id, stored.storedFileName(), stored.contentType(), stored.byteSize(), position);
		audit.record("SHOP_BOOK_IMAGES_CHANGED", ShopBookService.ENTITY, id);
		return queries.book(id);
	}

	@Transactional
	public StaffBook removeImage(UUID id, UUID imageId) {
		access.require(Permissions.SHOP_EDIT);
		books.locked(id);
		Picture picture = picture(id, imageId);
		jdbc.update("delete from shop_book_images where id = ? and book_id = ?", imageId, id);
		files.remove(picture.storedName());
		audit.record("SHOP_BOOK_IMAGES_CHANGED", ShopBookService.ENTITY, id);
		return queries.book(id);
	}

	/** Sets the gallery order: the ids must be every picture of the book, once each. */
	@Transactional
	public StaffBook orderImages(UUID id, List<UUID> ids) {
		access.require(Permissions.SHOP_EDIT);
		books.locked(id);
		List<UUID> current = jdbc.queryForList("select id from shop_book_images where book_id = ?", UUID.class, id);
		if (ids == null || ids.size() != current.size() || !new HashSet<>(ids).equals(new HashSet<>(current))) {
			throw ShopSupport.validation("ids", "Give every picture of the book once.");
		}
		int position = 0;
		for (UUID imageId : ids) {
			jdbc.update("update shop_book_images set position = ? where id = ?", position++, imageId);
		}
		audit.record("SHOP_BOOK_IMAGES_CHANGED", ShopBookService.ENTITY, id);
		return queries.book(id);
	}

	/** One gallery picture of a live book, drafts included. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> image(UUID id, UUID imageId) {
		access.require(Permissions.SHOP_VIEW);
		Picture picture = picture(id, imageId);
		return files.image(picture.storedName(), picture.contentType(), false);
	}

	@Transactional
	public StaffBook setSample(UUID id, MultipartFile file) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw row = books.locked(id);
		LocalFileStorage.StoredFile stored = files.storePdf(file, row.sampleStoredName());
		jdbc.update("""
				update shop_books set sample_stored_name = ?, sample_original_name = ?, sample_byte_size = ?, updated_by = ?,
				    updated_at = now() where id = ?
				""", stored.storedFileName(), stored.originalFileName(), stored.byteSize(), ShopSupport.actorId(), id);
		audit.record("SHOP_BOOK_SAMPLE_CHANGED", ShopBookService.ENTITY, id);
		return queries.book(id);
	}

	@Transactional
	public StaffBook removeSample(UUID id) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw row = books.locked(id);
		if (row.sampleStoredName() != null) {
			jdbc.update("""
					update shop_books set sample_stored_name = null, sample_original_name = null, sample_byte_size = null,
					    updated_by = ?, updated_at = now() where id = ?
					""", ShopSupport.actorId(), id);
			files.remove(row.sampleStoredName());
			audit.record("SHOP_BOOK_SAMPLE_CHANGED", ShopBookService.ENTITY, id);
		}
		return queries.book(id);
	}

	/** The Look-inside PDF of a live book, drafts included. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> sample(UUID id) {
		access.require(Permissions.SHOP_VIEW);
		List<String[]> rows = jdbc.query("select sample_stored_name, sample_original_name from shop_books where id = ? and deleted_at is null",
				(rs, i) -> new String[] { rs.getString(1), rs.getString(2) }, id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return files.pdf(rows.get(0)[0], rows.get(0)[1], false);
	}

	private Picture picture(UUID bookId, UUID imageId) {
		List<Picture> rows = jdbc.query("""
				select i.id, i.stored_name, i.content_type from shop_book_images i join shop_books b on b.id = i.book_id
				where i.id = ? and i.book_id = ? and b.deleted_at is null
				""", (ResultSet rs, int i) -> picture(rs), imageId, bookId);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private static Picture picture(ResultSet rs) throws SQLException {
		return new Picture(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3));
	}

}
