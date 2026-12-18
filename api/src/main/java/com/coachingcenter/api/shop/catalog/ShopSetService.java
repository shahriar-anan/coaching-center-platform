package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Book sets for the staff screens (contracts 3.3): a set is sold at its own price, and its books are listed with the list total and the
 * saving. A set needs at least 2 live books, all published, to be published. Changing a published set's price needs MONEY, as a book's
 * does (the contract does not name sets; this is the safer reading).
 */
@Service
public class ShopSetService {

	static final String ENTITY = "SHOP_SET";

	/** A book in a set, as the staff and the storefront name it. */
	public record Book(UUID id, String title, String coverUrl) {
	}

	/** One set in full. {@code books} and {@code bookIds} are the live books; {@code available} is true when every book is buyable. */
	public record StaffSet(UUID id, String titleEn, String titleBn, BigDecimal price, BigDecimal listTotal, BigDecimal save,
			List<Book> books, boolean available, String descriptionEn, String descriptionBn, String status, List<UUID> bookIds,
			int position) {
	}

	/** What the editor sends. The books are given in their order in the set. */
	public record SetInput(String titleEn, String titleBn, String descriptionEn, String descriptionBn, BigDecimal price,
			List<UUID> bookIds) {
	}

	/** A set's row, as stored. */
	private record SetRow(UUID id, String titleEn, String titleBn, String descriptionEn, String descriptionBn, BigDecimal price,
			String status, int position) {
	}

	/** A book of a set, including a deleted one (a set with a deleted book is not available). */
	private record BookRow(UUID id, String title, String coverStoredName, Instant updatedAt, BigDecimal listPrice, String status,
			Integer stockQty, boolean manualInStock, boolean deleted) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopNotices notices;

	public ShopSetService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopNotices notices) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.notices = notices;
	}

	@Transactional(readOnly = true)
	public List<StaffSet> list() {
		access.require(Permissions.SHOP_VIEW);
		List<UUID> ids = jdbc.queryForList("select id from shop_sets where deleted_at is null order by position, title_en", UUID.class);
		return ids.stream().map(this::load).toList();
	}

	@Transactional(readOnly = true)
	public StaffSet get(UUID id) {
		access.require(Permissions.SHOP_VIEW);
		return load(id);
	}

	@Transactional
	public StaffSet create(SetInput input) {
		access.require(Permissions.SHOP_EDIT);
		Clean clean = clean(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_sets (id, title_en, title_bn, description_en, description_bn, price, status, position, created_by)
				values (?, ?, ?, ?, ?, ?, 'DRAFT', (select coalesce(max(position), 0) + 1 from shop_sets where deleted_at is null), ?)
				""", id, clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(), clean.price(),
				ShopSupport.actorId());
		replaceBooks(id, clean.bookIds());
		audit.record("SHOP_SET_CREATED", ENTITY, id);
		return load(id);
	}

	@Transactional
	public StaffSet update(UUID id, SetInput input) {
		access.require(Permissions.SHOP_EDIT);
		SetRow old = locked(id);
		Clean clean = clean(input);
		boolean priceAlert = "PUBLISHED".equals(old.status()) && old.price().compareTo(clean.price()) != 0;
		if (priceAlert) {
			access.require(Permissions.SHOP_MONEY);
		}
		jdbc.update("""
				update shop_sets set title_en = ?, title_bn = ?, description_en = ?, description_bn = ?, price = ?, updated_at = now()
				where id = ?
				""", clean.titleEn(), clean.titleBn(), clean.descriptionEn(), clean.descriptionBn(), clean.price(), id);
		replaceBooks(id, clean.bookIds());
		audit.record("SHOP_SET_UPDATED", ENTITY, id);
		if (priceAlert) {
			notices.setPrice(id, old.titleEn(), old.price(), clean.price(), ShopSupport.actorId());
		}
		return load(id);
	}

	/** Shows the set. It needs at least 2 live books, every one of them published. */
	@Transactional
	public StaffSet publish(UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		SetRow old = locked(id);
		if ("PUBLISHED".equals(old.status())) {
			return load(id);
		}
		List<BookRow> books = books(id);
		long live = books.stream().filter(book -> !book.deleted()).count();
		if (live < 2) {
			throw ShopErrors.refuse("setTooFew");
		}
		if (books.stream().anyMatch(book -> book.deleted() || !ShopBookService.PUBLISHED.equals(book.status()))) {
			throw ShopErrors.refuse("setBookUnavailable");
		}
		jdbc.update("update shop_sets set status = 'PUBLISHED', updated_at = now() where id = ?", id);
		audit.record("SHOP_SET_PUBLISHED", ENTITY, id);
		return load(id);
	}

	@Transactional
	public StaffSet hide(UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		SetRow old = locked(id);
		if (!"PUBLISHED".equals(old.status())) {
			throw ShopErrors.refuse("notPublished");
		}
		jdbc.update("update shop_sets set status = 'HIDDEN', updated_at = now() where id = ?", id);
		audit.record("SHOP_SET_HIDDEN", ENTITY, id);
		return load(id);
	}

	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		locked(id);
		jdbc.update("update shop_sets set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record("SHOP_SET_DELETED", ENTITY, id);
	}

	// ---------------------------------------------------------------------------------------------------------------------------

	private record Clean(String titleEn, String titleBn, String descriptionEn, String descriptionBn, BigDecimal price,
			List<UUID> bookIds) {
	}

	private Clean clean(SetInput input) {
		if (input == null) {
			throw ShopSupport.validation("titleEn", "This is required.");
		}
		BigDecimal price = CatalogSupport.taka(input.price(), "price", true);
		if (price.signum() <= 0) {
			throw ShopSupport.validation("price", "Use an amount above zero.");
		}
		List<UUID> bookIds = new ArrayList<>();
		if (input.bookIds() != null) {
			for (UUID bookId : new LinkedHashSet<>(input.bookIds())) {
				if (bookId == null) {
					throw ShopSupport.validation("bookIds", "Choose books from the list.");
				}
				Long found = jdbc.queryForObject("select count(*) from shop_books where id = ? and deleted_at is null", Long.class, bookId);
				if (found == null || found == 0) {
					throw ShopSupport.validation("bookIds", "Choose books from the list.");
				}
				bookIds.add(bookId);
			}
		}
		return new Clean(ShopSupport.text(input.titleEn(), "titleEn", CatalogSupport.MAX_TITLE, true),
				ShopSupport.text(input.titleBn(), "titleBn", CatalogSupport.MAX_TITLE, true),
				ShopSupport.text(input.descriptionEn(), "descriptionEn", CatalogSupport.MAX_ABOUT, false),
				ShopSupport.text(input.descriptionBn(), "descriptionBn", CatalogSupport.MAX_ABOUT, false), price, bookIds);
	}

	private void replaceBooks(UUID setId, List<UUID> bookIds) {
		jdbc.update("delete from shop_set_books where set_id = ?", setId);
		for (int position = 0; position < bookIds.size(); position++) {
			jdbc.update("insert into shop_set_books (set_id, book_id, position) values (?, ?, ?)", setId, bookIds.get(position), position);
		}
	}

	private SetRow locked(UUID id) {
		List<SetRow> rows = jdbc.query("""
				select id, title_en, title_bn, description_en, description_bn, price, status, position from shop_sets
				where id = ? and deleted_at is null for update
				""", (rs, i) -> setRow(rs), id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private StaffSet load(UUID id) {
		SetRow row = jdbc.query("""
				select id, title_en, title_bn, description_en, description_bn, price, status, position from shop_sets
				where id = ? and deleted_at is null
				""", (rs, i) -> setRow(rs), id).stream().findFirst().orElseThrow(ShopSupport::notFound);
		List<BookRow> books = books(id);
		List<BookRow> live = books.stream().filter(book -> !book.deleted()).toList();
		BigDecimal listTotal = live.stream().map(BookRow::listPrice).reduce(BigDecimal.ZERO, BigDecimal::add);
		BigDecimal save = listTotal.subtract(row.price()).max(BigDecimal.ZERO);
		boolean available = !books.isEmpty() && books.stream()
				.allMatch(book -> !book.deleted() && ShopBookService.buyable(book.status(), book.stockQty(), book.manualInStock()));
		return new StaffSet(row.id(), row.titleEn(), row.titleBn(), row.price(), listTotal, save,
				live.stream().map(book -> new Book(book.id(), book.title(), coverUrl(book))).toList(), available, row.descriptionEn(),
				row.descriptionBn(), row.status(), live.stream().map(BookRow::id).toList(), row.position());
	}

	/** The books of a set in their order, deleted ones included. */
	private List<BookRow> books(UUID setId) {
		return jdbc.query("""
				select b.id, b.title, b.cover_stored_name, b.updated_at, b.list_price, b.status, b.stock_qty, b.manual_in_stock,
				       b.deleted_at
				from shop_set_books sb join shop_books b on b.id = sb.book_id
				where sb.set_id = ? order by sb.position
				""", (rs, i) -> bookRow(rs), setId);
	}

	private static String coverUrl(BookRow book) {
		return book.coverStoredName() == null ? null
				: "/api/v1/staff/shop/books/" + book.id() + "/cover?v=" + book.updatedAt().toEpochMilli();
	}

	private static SetRow setRow(ResultSet rs) throws SQLException {
		return new SetRow(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getString("description_en"), rs.getString("description_bn"), rs.getBigDecimal("price"), rs.getString("status"),
				rs.getInt("position"));
	}

	private static BookRow bookRow(ResultSet rs) throws SQLException {
		Timestamp updated = rs.getTimestamp("updated_at");
		return new BookRow(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("cover_stored_name"),
				updated.toInstant(), rs.getBigDecimal("list_price"), rs.getString("status"), rs.getObject("stock_qty", Integer.class),
				rs.getBoolean("manual_in_stock"), rs.getTimestamp("deleted_at") != null);
	}

}
