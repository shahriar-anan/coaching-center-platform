package com.coachingcenter.api.shop.catalog;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.FieldErrorDetail;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.BookRaw;
import com.coachingcenter.api.shop.catalog.ShopBookService.BookInput;

/**
 * The CSV import of books (contracts 3.3 and 6). A preview reads the file and checks every row the way the editor would; it keeps the
 * rows under a token for 30 minutes. A commit creates the missing writers, categories and tags, then creates drafts or updates books,
 * and refuses when any row had an error. A row matches a book by {@code id}, else by ISBN; a row without a match is a new draft.
 *
 * <p>An update takes the columns the file has. Columns the file does not have (contents, weight, low-stock level, the in or out flag,
 * the sale dates) keep the book's values. A blank stock keeps a book's count as it is.
 */
@Service
public class ShopBookImportService {

	static final int MAX_ROWS = 2000;

	static final long MAX_BYTES = 5L * 1024 * 1024;

	static final int MAX_TOKENS = 20;

	static final Duration TTL = Duration.ofMinutes(30);

	/** One row of the preview: the file line, what it does, its title and its errors. */
	public record PreviewRow(int line, String action, String title, List<String> errors) {
	}

	/** The preview: the token to commit with, the rows, and the counts. */
	public record Preview(String token, List<PreviewRow> rows, int creates, int updates, int errors) {
	}

	/** What a commit did. */
	public record Committed(int created, int updated) {
	}

	/** One planned row: the file line, the cells by header name, the book it updates (null for a new one) and its errors. */
	private record Row(int line, Map<String, String> cells, UUID bookId, List<String> errors) {

		String action() {
			return bookId == null ? "CREATE" : "UPDATE";
		}

	}

	private record Pending(UUID actor, Instant expires, List<Row> rows) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopBookService books;

	private final ShopBookQueries queries;

	private final Clock clock;

	private final Map<String, Pending> pending = new LinkedHashMap<>();

	public ShopBookImportService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopBookService books,
			ShopBookQueries queries, Clock clock) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.books = books;
		this.queries = queries;
		this.clock = clock;
	}

	/** Reads the file and checks every row. Nothing is changed yet. */
	@Transactional(readOnly = true)
	public Preview preview(MultipartFile file) {
		access.require(Permissions.SHOP_EDIT);
		if (file == null || file.isEmpty()) {
			throw ShopSupport.validation("file", "Choose a CSV file to upload.");
		}
		if (file.getSize() > MAX_BYTES) {
			throw ShopSupport.tooLarge();
		}
		List<List<String>> records = ShopBookCsv.parse(text(file));
		if (records.isEmpty() || !headerNames(records.get(0)).contains("title")) {
			throw ShopSupport.validation("file", "The first row needs a title column.");
		}
		if (records.size() - 1 > MAX_ROWS) {
			throw ShopSupport.validation("file", "Use at most " + MAX_ROWS + " rows in one file.");
		}
		List<String> header = headerNames(records.get(0));
		List<Row> rows = new ArrayList<>();
		for (int index = 1; index < records.size(); index++) {
			rows.add(plan(index + 1, cells(header, records.get(index))));
		}
		for (Row row : rows) {
			try {
				// The editor's own checks, so a file the preview accepts also commits.
				books.clean(build(row, false));
			}
			catch (ApiException exception) {
				row.errors().add(describe(exception));
			}
		}
		String token = UUID.randomUUID().toString();
		store(token, new Pending(ShopSupport.actorId(), clock.instant().plus(TTL), rows));
		List<PreviewRow> preview = rows.stream().map(row -> new PreviewRow(row.line(), row.action(), title(row), row.errors())).toList();
		int creates = (int) rows.stream().filter(row -> "CREATE".equals(row.action())).count();
		int errors = (int) rows.stream().filter(row -> !row.errors().isEmpty()).count();
		return new Preview(token, preview, creates, rows.size() - creates, errors);
	}

	/** Writes the rows of a preview. Refused when the token is unknown, expired or someone else's, or a row has errors. */
	@Transactional
	public Committed commit(String token) {
		access.require(Permissions.SHOP_EDIT);
		Pending found = take(token);
		if (found == null || !found.actor().equals(ShopSupport.actorId())) {
			throw ShopErrors.refuse("importExpired");
		}
		if (found.rows().stream().anyMatch(row -> !row.errors().isEmpty())) {
			throw ShopErrors.refuse("importHasErrors");
		}
		int created = 0;
		int updated = 0;
		for (Row row : found.rows()) {
			BookInput input = build(row, true);
			if (row.bookId() == null) {
				books.create(input);
				created++;
			}
			else {
				books.update(row.bookId(), input);
				updated++;
			}
		}
		audit.record("SHOP_BOOK_IMPORTED", "SHOP_IMPORT", UUID.randomUUID());
		return new Committed(created, updated);
	}

	/** The row's book: by id, else by ISBN, else none (a new one). An id or ISBN that matches nothing is an error. */
	private Row plan(int line, Map<String, String> cells) {
		List<String> errors = new ArrayList<>();
		UUID bookId = null;
		String id = cell(cells, "id");
		if (id != null) {
			try {
				bookId = UUID.fromString(id);
				if (!exists(bookId)) {
					errors.add("id: No book has this id.");
				}
			}
			catch (IllegalArgumentException exception) {
				errors.add("id: Not a book id.");
			}
		}
		else {
			String isbn = cell(cells, "isbn");
			if (isbn != null) {
				String digits = isbn.replaceAll("[\\s-]", "");
				List<UUID> matches = jdbc.queryForList(
						"select id from shop_books where isbn = ? and deleted_at is null order by created_at limit 1", UUID.class, digits);
				bookId = matches.isEmpty() ? null : matches.get(0);
			}
		}
		return new Row(line, cells, bookId, errors);
	}

	/**
	 * The editor's input for the row. A preview only looks up writers, categories and tags; a commit creates the missing ones.
	 * Throws the editor's own validation, so the import and the editor agree.
	 */
	private BookInput build(Row row, boolean create) {
		Map<String, String> c = row.cells();
		BookRaw old = row.bookId() == null ? null : queries.raw(row.bookId());
		BigDecimal salePrice = decimal(c, "sale_price", false);
		BigDecimal studentPrice = decimal(c, "student_price", false);
		String stockCell = cell(c, "stock");
		boolean stockCounted = stockCell == null ? old != null && old.stockQty() != null : true;
		Integer stockQty = stockCell == null ? null : integer(c, "stock", 0, Integer.MAX_VALUE);
		String saleStart = salePrice != null && old != null && old.saleStartsAt() != null ? old.saleStartsAt().toString() : null;
		String saleEnd = salePrice != null && old != null && old.saleEndsAt() != null ? old.saleEndsAt().toString() : null;
		return new BookInput(cell(c, "title"), cell(c, "subtitle"), language(c, old), categoryId(c, create), names(c, "writers", create, "shop_writers"),
				names(c, "tags", create, "shop_tags"), cell(c, "publisher"), cell(c, "edition"), integer(c, "year", null, null),
				cell(c, "updated_upto"), integer(c, "pages", null, null), cell(c, "isbn"), cell(c, "description"),
				old == null ? null : old.contents(),
				cell(c, "aliases"), decimal(c, "list_price", true), salePrice, saleStart, saleEnd, studentPrice,
				old == null ? null : old.weightGrams(), own(c), stockCounted, stockQty, old == null || old.manualInStock(),
				old == null ? null : old.lowStockLevel());
	}

	private String language(Map<String, String> c, BookRaw old) {
		String language = cell(c, "language");
		if (language != null) {
			return language;
		}
		// A new book with no language is taken as Bangla.
		return old != null ? old.language() : "BN";
	}

	private UUID categoryId(Map<String, String> c, boolean create) {
		String name = cell(c, "category");
		if (name == null) {
			return null;
		}
		return create ? ensure("shop_categories", name) : find("shop_categories", name);
	}

	/** Writers or tags named in a cell, separated by semicolons. A preview skips the names it can't find. */
	private List<UUID> names(Map<String, String> c, String column, boolean create, String table) {
		List<UUID> ids = new ArrayList<>();
		String value = cell(c, column);
		if (value == null) {
			return ids;
		}
		for (String name : value.split(";")) {
			String trimmed = name.trim();
			if (trimmed.isEmpty()) {
				continue;
			}
			if (trimmed.length() > CatalogSupport.MAX_TITLE) {
				throw ShopSupport.validation(column, "Use at most " + CatalogSupport.MAX_TITLE + " characters for each name.");
			}
			UUID id = create ? ensure(table, trimmed) : find(table, trimmed);
			if (id != null && !ids.contains(id)) {
				ids.add(id);
			}
		}
		return ids;
	}

	/** The live row whose English or Bangla title (or name, for writers) matches, ignoring case. */
	private UUID find(String table, String name) {
		String column = "shop_writers".equals(table) ? "name" : "title";
		List<UUID> found = jdbc.queryForList("select id from " + table + " where deleted_at is null and (lower(" + column + "_en) = lower(?)"
				+ " or lower(" + column + "_bn) = lower(?)) order by " + column + "_en limit 1", UUID.class, name, name);
		return found.isEmpty() ? null : found.get(0);
	}

	/** The matching row, or a new one with the name in both languages. */
	private UUID ensure(String table, String name) {
		UUID id = find(table, name);
		if (id != null) {
			return id;
		}
		if (name.length() > CatalogSupport.MAX_TITLE) {
			throw ShopSupport.validation("name", "Use at most " + CatalogSupport.MAX_TITLE + " characters.");
		}
		UUID created = UUID.randomUUID();
		if ("shop_writers".equals(table)) {
			jdbc.update("insert into shop_writers (id, name_en, name_bn) values (?, ?, ?)", created, name, name);
		}
		else {
			jdbc.update("insert into " + table + " (id, title_en, title_bn, position) values (?, ?, ?,"
					+ " (select coalesce(max(position), 0) + 1 from " + table + " where deleted_at is null))", created, name, name);
		}
		return created;
	}

	private boolean own(Map<String, String> c) {
		String value = cell(c, "own");
		if (value == null) {
			return false;
		}
		return switch (value.toLowerCase()) {
			case "yes", "y", "true", "1" -> true;
			case "no", "n", "false", "0" -> false;
			default -> throw ShopSupport.validation("own", "Use yes or no.");
		};
	}

	private static BigDecimal decimal(Map<String, String> c, String column, boolean required) {
		String value = cell(c, column);
		if (value == null) {
			if (required) {
				throw ShopSupport.validation(column, "This is required.");
			}
			return null;
		}
		try {
			return new BigDecimal(value);
		}
		catch (NumberFormatException exception) {
			throw ShopSupport.validation(column, "Use a number.");
		}
	}

	/** A whole number from the cell, checked against the range when one is given; null when blank. */
	private static Integer integer(Map<String, String> c, String column, Integer min, Integer max) {
		String value = cell(c, column);
		if (value == null) {
			return null;
		}
		try {
			int number = Integer.parseInt(value);
			if ((min != null && number < min) || (max != null && number > max)) {
				throw ShopSupport.validation(column, "Use a whole number from " + min + " to " + max + ".");
			}
			return number;
		}
		catch (NumberFormatException exception) {
			throw ShopSupport.validation(column, "Use a whole number.");
		}
	}

	/** The trimmed cell, or null when blank. A text cell that the export guarded is read back as it was. */
	private static String cell(Map<String, String> c, String column) {
		String value = c.get(column);
		if (value == null) {
			return null;
		}
		String trimmed = ShopBookCsv.unguard(value.trim());
		return trimmed.isEmpty() ? null : trimmed;
	}

	private boolean exists(UUID id) {
		Long found = jdbc.queryForObject("select count(*) from shop_books where id = ? and deleted_at is null", Long.class, id);
		return found != null && found > 0;
	}

	private static String title(Row row) {
		String title = cell(row.cells(), "title");
		return title == null ? "" : title;
	}

	private static List<String> headerNames(List<String> header) {
		List<String> names = new ArrayList<>();
		for (String name : header) {
			names.add(name.trim().toLowerCase());
		}
		return names;
	}

	private static Map<String, String> cells(List<String> header, List<String> values) {
		Map<String, String> cells = new HashMap<>();
		for (int index = 0; index < header.size(); index++) {
			cells.put(header.get(index), index < values.size() ? values.get(index) : "");
		}
		return cells;
	}

	private static String describe(ApiException exception) {
		if (exception.details() instanceof List<?> details && !details.isEmpty() && details.get(0) instanceof FieldErrorDetail detail) {
			return detail.field() + ": " + detail.message();
		}
		return exception.getMessage();
	}

	private static String text(MultipartFile file) {
		try {
			return new String(file.getBytes(), StandardCharsets.UTF_8);
		}
		catch (IOException exception) {
			throw ShopSupport.validation("file", "The file can't be read.");
		}
	}

	/** Keeps at most {@link #MAX_TOKENS} previews: the expired ones go, then the oldest. */
	private synchronized void store(String token, Pending preview) {
		Instant now = clock.instant();
		pending.values().removeIf(entry -> entry.expires().isBefore(now));
		while (pending.size() >= MAX_TOKENS) {
			Iterator<String> oldest = pending.keySet().iterator();
			oldest.next();
			oldest.remove();
		}
		pending.put(token, preview);
	}

	/** Takes a preview out, so it is committed once. Null when it is unknown or expired. */
	private synchronized Pending take(String token) {
		Pending found = pending.remove(token);
		if (found == null || found.expires().isBefore(clock.instant())) {
			return null;
		}
		return found;
	}

}
