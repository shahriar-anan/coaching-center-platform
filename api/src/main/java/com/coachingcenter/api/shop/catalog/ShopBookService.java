package com.coachingcenter.api.shop.catalog;

import static com.coachingcenter.api.shop.catalog.CatalogSupport.DHAKA;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.exams.RichTextSanitizer;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopRestock;
import com.coachingcenter.api.shop.ShopSearchText;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.BookRaw;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.Filter;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBook;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBookRow;

/**
 * Books for the staff screens: the list, one book, create, edit, publish, hide, delete and duplicate (contracts 3.3, 4 and 6).
 * A draft is editable with EDIT; a published book needs PUBLISH to edit, and MONEY to change its prices. Every save refreshes the
 * book's search text. Stock changes after a start go through {@link ShopStock}, never through this service.
 */
@Service
public class ShopBookService {

	static final String ENTITY = "SHOP_BOOK";

	static final String DRAFT = "DRAFT";

	static final String PUBLISHED = "PUBLISHED";

	static final String HIDDEN = "HIDDEN";

	/** The columns a book's editor writes, in the order {@link #values} gives them. */
	private static final String[] WRITE = { "title", "subtitle", "language", "category_id", "publisher", "edition", "published_year",
			"updated_upto", "pages", "isbn", "description", "contents", "aliases", "list_price", "sale_price", "sale_starts_at",
			"sale_ends_at", "student_price", "weight_grams", "own", "manual_in_stock", "low_stock_level" };

	/** What the editor sends (contracts section 4). Sale dates are a day ({@code YYYY-MM-DD}) or an ISO instant. */
	public record BookInput(String title, String subtitle, String language, UUID categoryId, List<UUID> writerIds, List<UUID> tagIds,
			String publisher, String edition, Integer publishedYear, String updatedUpto, Integer pages, String isbn, String description,
			String contents, String aliases, BigDecimal listPrice, BigDecimal salePrice, String saleStartsAt, String saleEndsAt,
			BigDecimal studentPrice, Integer weightGrams, boolean own, boolean stockCounted, Integer stockQty, boolean manualInStock,
			Integer lowStockLevel) {
	}

	/** The checked input. */
	record Clean(String title, String subtitle, String language, UUID categoryId, String publisher, String edition, Integer publishedYear,
			String updatedUpto, Integer pages, String isbn, String description, String contents, String aliases, BigDecimal listPrice,
			BigDecimal salePrice, Instant saleStartsAt, Instant saleEndsAt, BigDecimal studentPrice, Integer weightGrams, boolean own,
			boolean stockCounted, Integer stockQty, boolean manualInStock, Integer lowStockLevel, List<UUID> writerIds, List<UUID> tagIds) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopSearchText searchText;

	private final RichTextSanitizer sanitizer;

	private final ShopRestock restock;

	private final ShopStock stock;

	private final ShopBookQueries queries;

	private final Clock clock;

	private final ShopNotices notices;

	public ShopBookService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopSearchText searchText,
			RichTextSanitizer sanitizer, ShopRestock restock, ShopStock stock, ShopBookQueries queries, Clock clock,
			ShopNotices notices) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.searchText = searchText;
		this.sanitizer = sanitizer;
		this.restock = restock;
		this.stock = stock;
		this.queries = queries;
		this.clock = clock;
		this.notices = notices;
	}

	@Transactional(readOnly = true)
	public StaffPage<StaffBookRow> list(String query, UUID category, String status, String stockFilter, Boolean sale, int page) {
		access.require(Permissions.SHOP_VIEW);
		return queries.page(new Filter(query, category, status(status), stockFilter, sale), Math.max(0, page));
	}

	@Transactional(readOnly = true)
	public StaffBook get(UUID id) {
		access.require(Permissions.SHOP_VIEW);
		return queries.book(id);
	}

	/** A new draft. A count, if asked for, starts with a {@code START} move. */
	@Transactional
	public StaffBook create(BookInput input) {
		access.require(Permissions.SHOP_EDIT);
		Clean clean = clean(input);
		UUID actor = ShopSupport.actorId();
		UUID id = UUID.randomUUID();
		List<Object> args = new ArrayList<>();
		args.add(id);
		args.addAll(Arrays.asList(values(clean)));
		args.add(actor);
		args.add(actor);
		jdbc.update("insert into shop_books (id, " + String.join(", ", WRITE) + ", status, search_text, created_by, updated_by)"
				+ " values (?, " + "?, ".repeat(WRITE.length - 1) + "?, '" + DRAFT + "', '', ?, ?)", args.toArray());
		replaceLinks(id, clean);
		startCount(id, clean, actor);
		searchText.refresh(id);
		audit.record("SHOP_BOOK_CREATED", ENTITY, id);
		return queries.book(id);
	}

	/**
	 * Saves a book. A published book needs PUBLISH, and a change to its prices needs MONEY. A count is kept as it is: a book that
	 * already has one ignores {@code stockQty} here (stock changes go through the stock adjustment).
	 */
	@Transactional
	public StaffBook update(UUID id, BookInput input) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw old = locked(id);
		boolean published = PUBLISHED.equals(old.status());
		if (published) {
			access.require(Permissions.SHOP_PUBLISH);
		}
		Clean clean = clean(input);
		boolean priceAlert = published && pricesChanged(old, clean);
		if (published && pricesChanged(old, clean)) {
			access.require(Permissions.SHOP_MONEY);
		}
		boolean wasBuyable = buyable(old.status(), old.stockQty(), old.manualInStock());
		UUID actor = ShopSupport.actorId();
		Integer keptCount = clean.stockCounted() ? old.stockQty() : null;
		List<Object> args = new ArrayList<>(Arrays.asList(values(clean)));
		args.add(keptCount);
		args.add(actor);
		args.add(id);
		jdbc.update("update shop_books set " + Arrays.stream(WRITE).map(column -> column + " = ?").collect(Collectors.joining(", "))
				+ ", stock_qty = ?, updated_by = ?, updated_at = now() where id = ?", args.toArray());
		replaceLinks(id, clean);
		if (clean.stockCounted() && old.stockQty() == null) {
			startCount(id, clean, actor);
		}
		stock.settleLowStock(id);
		BookRaw after = queries.raw(id);
		if (!wasBuyable && buyable(after.status(), after.stockQty(), after.manualInStock())) {
			restock.bookAvailable(id);
		}
		searchText.refresh(id);
		audit.record("SHOP_BOOK_UPDATED", ENTITY, id);
		if (priceAlert) {
			notices.bookPrice(id, old.title(), old.listPrice(), clean.listPrice(), old.salePrice(), clean.salePrice(),
					old.studentPrice(), clean.studentPrice(), actor);
		}
		return queries.book(id);
	}

	/** Shows the book to visitors. It needs a category and a list price above zero. */
	@Transactional
	public StaffBook publish(UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		BookRaw old = locked(id);
		if (PUBLISHED.equals(old.status())) {
			return queries.book(id);
		}
		if (old.listPrice().signum() <= 0) {
			throw ShopErrors.refuse("publishNeedsPrice");
		}
		if (old.categoryId() == null) {
			throw ShopErrors.refuse("publishNeedsCategory");
		}
		UUID actor = ShopSupport.actorId();
		jdbc.update("update shop_books set status = ?, published_at = coalesce(published_at, now()), updated_by = ?, updated_at = now()"
				+ " where id = ?", PUBLISHED, actor, id);
		if (ShopStock.buyable(old.stockQty(), old.manualInStock())) {
			restock.bookAvailable(id);
		}
		audit.record("SHOP_BOOK_PUBLISHED", ENTITY, id);
		return queries.book(id);
	}

	/** Takes a published book off the site. It can be published again. */
	@Transactional
	public StaffBook hide(UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		BookRaw old = locked(id);
		if (!PUBLISHED.equals(old.status())) {
			throw ShopErrors.refuse("notPublished");
		}
		jdbc.update("update shop_books set status = ?, updated_by = ?, updated_at = now() where id = ?", HIDDEN, ShopSupport.actorId(), id);
		audit.record("SHOP_BOOK_HIDDEN", ENTITY, id);
		return queries.book(id);
	}

	/**
	 * Soft delete. The files stay: a delivered order still shows the book's cover, so nothing is removed from disk.
	 */
	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		locked(id);
		jdbc.update("update shop_books set deleted_at = now(), updated_by = ?, updated_at = now() where id = ?", ShopSupport.actorId(), id);
		audit.record("SHOP_BOOK_DELETED", ENTITY, id);
	}

	/**
	 * A draft copy: title with " (copy)", the same texts, prices, links and settings, and no stock (out until staff mark it in). The ISBN
	 * is left off, so an import can't match the copy to the original. No files are copied.
	 */
	@Transactional
	public StaffBook duplicate(UUID id) {
		access.require(Permissions.SHOP_EDIT);
		BookRaw source = queries.raw(id);
		UUID copy = UUID.randomUUID();
		UUID actor = ShopSupport.actorId();
		String title = source.title().length() + " (copy)".length() > CatalogSupport.MAX_BOOK_TITLE
				? source.title().substring(0, CatalogSupport.MAX_BOOK_TITLE - " (copy)".length()) + " (copy)"
				: source.title() + " (copy)";
		jdbc.update("""
				insert into shop_books (id, title, subtitle, language, category_id, publisher, edition, published_year, updated_upto,
				    pages, isbn, description, contents, aliases, list_price, sale_price, sale_starts_at, sale_ends_at, student_price,
				    weight_grams, own, stock_qty, manual_in_stock, low_stock_level, status, search_text, created_by, updated_by)
				select cast(? as uuid), ?, subtitle, language, category_id, publisher, edition, published_year, updated_upto, pages,
				    cast(null as varchar), description, contents, aliases, list_price, sale_price, sale_starts_at, sale_ends_at,
				    student_price, weight_grams, own, cast(null as integer), false, low_stock_level, 'DRAFT', '',
				    cast(? as uuid), cast(? as uuid)
				from shop_books where id = ?
				""", copy, title, actor, actor, id);
		jdbc.update("insert into shop_book_writers (book_id, writer_id, position) select ?, writer_id, position"
				+ " from shop_book_writers where book_id = ?", copy, id);
		jdbc.update("insert into shop_book_tags (book_id, tag_id) select ?, tag_id from shop_book_tags where book_id = ?", copy, id);
		searchText.refresh(copy);
		audit.record("SHOP_BOOK_DUPLICATED", ENTITY, copy);
		return queries.book(copy);
	}

	// ---------------------------------------------------------------------------------------------------------------------------

	/** Locks a live book for the rest of the transaction and returns its stored columns. */
	BookRaw locked(UUID id) {
		List<UUID> rows = jdbc.queryForList("select id from shop_books where id = ? and deleted_at is null for update", UUID.class, id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return queries.raw(id);
	}

	/** The status when it is one of the three, or null. */
	private static String status(String value) {
		if (value == null || value.isBlank()) {
			return null;
		}
		String status = value.trim().toUpperCase();
		if (!DRAFT.equals(status) && !PUBLISHED.equals(status) && !HIDDEN.equals(status)) {
			throw ShopSupport.validation("status", "Choose draft, published or hidden.");
		}
		return status;
	}

	static boolean buyable(String status, Integer qty, boolean manualInStock) {
		return PUBLISHED.equals(status) && ShopStock.buyable(qty, manualInStock);
	}

	private static boolean pricesChanged(BookRaw old, Clean clean) {
		return !same(old.listPrice(), clean.listPrice()) || !same(old.salePrice(), clean.salePrice())
				|| !Objects.equals(old.saleStartsAt(), clean.saleStartsAt()) || !Objects.equals(old.saleEndsAt(), clean.saleEndsAt())
				|| !same(old.studentPrice(), clean.studentPrice());
	}

	private static boolean same(BigDecimal a, BigDecimal b) {
		return a == null ? b == null : b != null && a.compareTo(b) == 0;
	}

	/** A count that is switched on starts with the given count (0 when none is given). */
	private void startCount(UUID id, Clean clean, UUID actor) {
		if (clean.stockCounted()) {
			stock.move(id, clean.stockQty() == null ? 0 : clean.stockQty(), "START", null, null, actor);
		}
	}

	private void replaceLinks(UUID id, Clean clean) {
		jdbc.update("delete from shop_book_writers where book_id = ?", id);
		for (int position = 0; position < clean.writerIds().size(); position++) {
			jdbc.update("insert into shop_book_writers (book_id, writer_id, position) values (?, ?, ?)", id,
					clean.writerIds().get(position), position);
		}
		jdbc.update("delete from shop_book_tags where book_id = ?", id);
		for (UUID tag : clean.tagIds()) {
			jdbc.update("insert into shop_book_tags (book_id, tag_id) values (?, ?)", id, tag);
		}
	}

	private Object[] values(Clean c) {
		return new Object[] { c.title(), c.subtitle(), c.language(), c.categoryId(), c.publisher(), c.edition(), c.publishedYear(),
				c.updatedUpto(), c.pages(), c.isbn(), c.description(), c.contents(), c.aliases(), c.listPrice(), c.salePrice(),
				instant(c.saleStartsAt()), instant(c.saleEndsAt()), c.studentPrice(), c.weightGrams(), c.own(), c.manualInStock(),
				c.lowStockLevel() };
	}

	private static Timestamp instant(Instant value) {
		return value == null ? null : Timestamp.from(value);
	}

	/** Checks every field of the input. Refusals are the bookstore's (409); a bad value is a field error (400). */
	Clean clean(BookInput in) {
		if (in == null) {
			throw ShopSupport.validation("title", "This is required.");
		}
		String title = ShopSupport.text(in.title(), "title", CatalogSupport.MAX_BOOK_TITLE, true);
		String subtitle = ShopSupport.text(in.subtitle(), "subtitle", CatalogSupport.MAX_BOOK_TITLE, false);
		String language = language(in.language());
		UUID categoryId = in.categoryId();
		if (categoryId != null) {
			requireLive("shop_categories", categoryId, "categoryId");
		}
		BigDecimal list = CatalogSupport.taka(in.listPrice(), "listPrice", true);
		BigDecimal sale = CatalogSupport.taka(in.salePrice(), "salePrice", false);
		if (sale != null && sale.compareTo(list) >= 0) {
			throw ShopErrors.refuse("salePriceTooHigh");
		}
		Instant saleStart = null;
		Instant saleEnd = null;
		if (sale != null) {
			saleStart = CatalogSupport.start(in.saleStartsAt(), "saleStartsAt");
			saleEnd = CatalogSupport.end(in.saleEndsAt(), "saleEndsAt");
			if (saleStart != null && saleEnd != null && !saleStart.isBefore(saleEnd)) {
				throw ShopErrors.refuse("saleDates");
			}
		}
		BigDecimal student = CatalogSupport.taka(in.studentPrice(), "studentPrice", false);
		if (student != null && student.compareTo(list) >= 0) {
			throw ShopErrors.refuse("salePriceTooHigh");
		}
		if (in.stockQty() != null && in.stockQty() < 0) {
			throw ShopSupport.validation("stockQty", "Use 0 or more.");
		}
		return new Clean(title, subtitle, language, categoryId,
				ShopSupport.text(in.publisher(), "publisher", CatalogSupport.MAX_BOOK_SHORT, false),
				ShopSupport.text(in.edition(), "edition", CatalogSupport.MAX_EDITION, false), year(in.publishedYear()),
				ShopSupport.text(in.updatedUpto(), "updatedUpto", CatalogSupport.MAX_BOOK_SHORT, false), pages(in.pages()),
				CatalogSupport.isbn(in.isbn()), description(in.description()),
				ShopSupport.text(in.contents(), "contents", CatalogSupport.MAX_CONTENTS, false),
				ShopSupport.text(in.aliases(), "aliases", CatalogSupport.MAX_ALIASES, false), list, sale, saleStart, saleEnd, student,
				weight(in.weightGrams()), in.own(), in.stockCounted(), in.stockQty(), in.manualInStock(), lowStock(in.lowStockLevel()),
				distinctLive(in.writerIds(), "shop_writers", "writerIds"), distinctLive(in.tagIds(), "shop_tags", "tagIds"));
	}

	private static String language(String value) {
		String language = value == null ? "" : value.trim().toUpperCase();
		if (!"BN".equals(language) && !"EN".equals(language) && !"BOTH".equals(language)) {
			throw ShopSupport.validation("language", "Choose Bangla, English or both.");
		}
		return language;
	}

	private void requireLive(String table, UUID id, String field) {
		Long found = jdbc.queryForObject("select count(*) from " + table + " where id = ? and deleted_at is null", Long.class, id);
		if (found == null || found == 0) {
			throw ShopSupport.validation(field, "Choose one from the list.");
		}
	}

	/** The ids in the given order with repeats removed; each must be a live row of the table. */
	private List<UUID> distinctLive(List<UUID> ids, String table, String field) {
		if (ids == null || ids.isEmpty()) {
			return List.of();
		}
		List<UUID> distinct = new ArrayList<>(new LinkedHashSet<>(ids));
		for (UUID id : distinct) {
			if (id == null) {
				throw ShopSupport.validation(field, "Choose from the list.");
			}
			requireLive(table, id, field);
		}
		return distinct;
	}

	private Integer year(Integer year) {
		if (year == null) {
			return null;
		}
		int last = LocalDate.now(clock.withZone(DHAKA)).getYear() + 1;
		if (year < 1900 || year > last) {
			throw ShopSupport.validation("publishedYear", "Use a year from 1900 to " + last + ".");
		}
		return year;
	}

	private static Integer pages(Integer pages) {
		return range(pages, 1, 5000, "pages");
	}

	private static Integer weight(Integer grams) {
		return range(grams, 1, 50_000, "weightGrams");
	}

	private static Integer lowStock(Integer level) {
		return range(level, 0, 1000, "lowStockLevel");
	}

	private static Integer range(Integer value, int min, int max, String field) {
		if (value == null) {
			return null;
		}
		if (value < min || value > max) {
			throw ShopSupport.validation(field, "Use a number from " + min + " to " + max + ".");
		}
		return value;
	}

	/** The cleaned HTML of the description, or null when it has no text. */
	private String description(String html) {
		if (html == null || html.isBlank()) {
			return null;
		}
		String clean = sanitizer.clean(html.trim());
		return clean == null || clean.isBlank() ? null : clean;
	}

}
