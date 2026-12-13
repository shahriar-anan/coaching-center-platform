package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopPricing.Price;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Reads books for the staff screens: the list rows with their filters, and one book with its detail. Drafts and hidden books are
 * included; deleted ones are not. Prices come from {@link ShopPricing} for a visitor (no student price); availability from
 * {@link ShopStock}. {@code sold30} counts copies in orders that were confirmed and not returned, in the last 30 days.
 */
@Component
public class ShopBookQueries {

	static final int PAGE_SIZE = 50;

	/** Order statuses that count as sold: CONFIRMED and later, not cancelled, expired or returned. */
	private static final String SOLD = "'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'READY_FOR_PICKUP', 'COLLECTED'";

	private static final String COLUMNS = """
			select b.id, b.title, b.subtitle, b.language, b.category_id, b.publisher, b.edition, b.published_year,
			       b.updated_upto, b.pages, b.isbn, b.description, b.contents, b.aliases, b.list_price, b.sale_price,
			       b.sale_starts_at, b.sale_ends_at, b.student_price, b.weight_grams, b.own, b.stock_qty, b.manual_in_stock,
			       b.low_stock_level, b.status, b.cover_stored_name, b.sample_stored_name, b.sample_original_name,
			       b.published_at, b.created_at, b.updated_at,
			       (select string_agg(coalesce(nullif(w.name_en, ''), w.name_bn), ', ' order by bw.position)
			          from shop_book_writers bw join shop_writers w on w.id = bw.writer_id
			          where bw.book_id = b.id and w.deleted_at is null) as writers,
			       coalesce((select sum(oi.qty) from shop_order_items oi join shop_orders o on o.id = oi.order_id
			          where oi.book_id = b.id and o.status in (%s) and o.created_at >= :since), 0) as sold30
			from shop_books b
			""".formatted(SOLD);

	/** One list row, as the staff table shows it. {@code stockQty} is null for a book without a count. */
	public record StaffBookRow(UUID id, String title, String writers, UUID categoryId, String status, String coverUrl,
			BigDecimal listPrice, Price price, Integer stockQty, boolean manualInStock, String availability, Integer lowStockLevel,
			long sold30, Instant updatedAt) {
	}

	/** A gallery picture: its id and where the staff screens load it. */
	public record Image(UUID id, String url) {
	}

	/** One book in full, for the editor and the book page. */
	public record StaffBook(UUID id, String title, String writers, UUID categoryId, String status, String coverUrl,
			BigDecimal listPrice, Price price, Integer stockQty, boolean manualInStock, String availability, Integer lowStockLevel,
			long sold30, Instant updatedAt, String subtitle, String language, List<UUID> writerIds, List<UUID> tagIds,
			String publisher, String edition, Integer publishedYear, String updatedUpto, Integer pages, String isbn,
			String description, String contents, String aliases, BigDecimal salePrice, Instant saleStartsAt, Instant saleEndsAt,
			BigDecimal studentPrice, Integer weightGrams, boolean own, List<Image> images, String sampleUrl, String sampleName,
			Instant publishedAt, Instant createdAt) {
	}

	/** The stored columns of one book, as {@link #COLUMNS} reads them. */
	record BookRaw(UUID id, String title, String subtitle, String language, UUID categoryId, String publisher, String edition,
			Integer publishedYear, String updatedUpto, Integer pages, String isbn, String description, String contents, String aliases,
			BigDecimal listPrice, BigDecimal salePrice, Instant saleStartsAt, Instant saleEndsAt, BigDecimal studentPrice,
			Integer weightGrams, boolean own, Integer stockQty, boolean manualInStock, Integer lowStockLevel, String status,
			String coverStoredName, String sampleStoredName, String sampleOriginalName, Instant publishedAt, Instant createdAt,
			Instant updatedAt, String writers, long sold30) {
	}

	/** The list filters; a null field is not applied. {@code stock} is LOW, OUT, COUNTED or MANUAL. */
	public record Filter(String query, UUID category, String status, String stock, Boolean sale) {
	}

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopPricing pricing;

	private final ShopSettings settings;

	private final Clock clock;

	public ShopBookQueries(JdbcTemplate jdbc, ShopPricing pricing, ShopSettings settings, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.pricing = pricing;
		this.settings = settings;
		this.clock = clock;
	}

	/** One page of the list, 50 a page, newest change first. */
	@Transactional(readOnly = true)
	public StaffPage<StaffBookRow> page(Filter filter, int page) {
		Instant now = clock.instant();
		int lowDefault = settings.get().lowStockDefault();
		MapSqlParameterSource params = new MapSqlParameterSource().addValue("since", Timestamp.from(now.minus(30, ChronoUnit.DAYS)))
				.addValue("now", Timestamp.from(now)).addValue("lowDefault", lowDefault);
		StringBuilder where = new StringBuilder(" where b.deleted_at is null");
		String pattern = CatalogSupport.like(filter.query());
		if (pattern != null) {
			where.append(" and b.search_text like :query");
			params.addValue("query", pattern);
		}
		if (filter.category() != null) {
			where.append(" and b.category_id = :category");
			params.addValue("category", filter.category());
		}
		if (filter.status() != null) {
			where.append(" and b.status = :status");
			params.addValue("status", filter.status());
		}
		String stock = stockClause(filter.stock());
		if (stock != null) {
			where.append(stock);
		}
		if (Boolean.TRUE.equals(filter.sale())) {
			where.append(" and b.sale_price is not null and (b.sale_starts_at is null or b.sale_starts_at <= :now)"
					+ " and (b.sale_ends_at is null or b.sale_ends_at > :now)");
		}
		Long total = jdbc.queryForObject("select count(*) from shop_books b" + where, params, Long.class);
		params.addValue("limit", PAGE_SIZE).addValue("offset", (long) page * PAGE_SIZE);
		List<BookRaw> raws = jdbc.query(COLUMNS + where + " order by b.updated_at desc, b.title limit :limit offset :offset", params,
				(rs, i) -> raw(rs));
		Map<UUID, Price> prices = pricing.prices(raws.stream().map(BookRaw::id).toList(), pricing.context(null));
		List<StaffBookRow> items = raws.stream().map(raw -> row(raw, prices, lowDefault)).toList();
		return StaffPage.of(items, total == null ? 0 : total, page, PAGE_SIZE);
	}

	/** One list row, for the answer of a stock change. A deleted or missing book is 404. */
	@Transactional(readOnly = true)
	public StaffBookRow row(UUID id) {
		List<BookRaw> raws = jdbc.query(COLUMNS + " where b.id = :id and b.deleted_at is null",
				new MapSqlParameterSource("id", id).addValue("since", Timestamp.from(clock.instant().minus(30, ChronoUnit.DAYS))),
				(rs, i) -> raw(rs));
		if (raws.isEmpty()) {
			throw ShopSupport.notFound();
		}
		Map<UUID, Price> prices = pricing.prices(List.of(id), pricing.context(null));
		return row(raws.get(0), prices, settings.get().lowStockDefault());
	}

	/** Every published book as a list row, by title. The low-stock list filters these. */
	@Transactional(readOnly = true)
	public List<StaffBookRow> published() {
		Instant now = clock.instant();
		int lowDefault = settings.get().lowStockDefault();
		List<BookRaw> raws = jdbc.query(COLUMNS + " where b.deleted_at is null and b.status = 'PUBLISHED' order by b.title",
				new MapSqlParameterSource("since", Timestamp.from(now.minus(30, ChronoUnit.DAYS))), (rs, i) -> raw(rs));
		Map<UUID, Price> prices = pricing.prices(raws.stream().map(BookRaw::id).toList(), pricing.context(null));
		return raws.stream().map(raw -> row(raw, prices, lowDefault)).toList();
	}

	/** One book in full, drafts included. A deleted or missing book is 404. */
	@Transactional(readOnly = true)
	public StaffBook book(UUID id) {
		Instant now = clock.instant();
		List<BookRaw> raws = jdbc.query(COLUMNS + " where b.id = :id and b.deleted_at is null",
				new MapSqlParameterSource("id", id).addValue("since", Timestamp.from(now.minus(30, ChronoUnit.DAYS))),
				(rs, i) -> raw(rs));
		if (raws.isEmpty()) {
			throw ShopSupport.notFound();
		}
		BookRaw raw = raws.get(0);
		int lowDefault = settings.get().lowStockDefault();
		Price price = pricing.prices(List.of(id), pricing.context(null)).get(id);
		String availability = ShopStock.availability(raw.stockQty(), raw.manualInStock(), raw.lowStockLevel(), lowDefault);
		List<UUID> writerIds = jdbc.queryForList("select writer_id from shop_book_writers where book_id = :id order by position",
				Map.of("id", id), UUID.class);
		List<UUID> tagIds = jdbc.queryForList("select tag_id from shop_book_tags where book_id = :id", Map.of("id", id), UUID.class);
		List<Image> images = jdbc.query("select id from shop_book_images where book_id = :id order by position, created_at",
				Map.of("id", id), (rs, i) -> rs.getObject(1, UUID.class)).stream()
				.map(imageId -> new Image(imageId, "/api/v1/staff/shop/books/" + id + "/images/" + imageId)).toList();
		return new StaffBook(raw.id(), raw.title(), writers(raw), raw.categoryId(), raw.status(), coverUrl(raw), raw.listPrice(), price,
				raw.stockQty(), raw.manualInStock(), availability, raw.lowStockLevel(), raw.sold30(), raw.updatedAt(), raw.subtitle(),
				raw.language(), writerIds, tagIds, raw.publisher(), raw.edition(), raw.publishedYear(), raw.updatedUpto(), raw.pages(),
				raw.isbn(), raw.description(), raw.contents(), raw.aliases(), raw.salePrice(), raw.saleStartsAt(), raw.saleEndsAt(),
				raw.studentPrice(), raw.weightGrams(), raw.own(), images,
				raw.sampleStoredName() == null ? null : "/api/v1/staff/shop/books/" + id + "/sample", raw.sampleOriginalName(),
				raw.publishedAt(), raw.createdAt());
	}

	/** The stored columns of a book, read in the caller's transaction, so the caller sees what it locked. */
	@Transactional(readOnly = true)
	public BookRaw raw(UUID id) {
		List<BookRaw> raws = jdbc.query(COLUMNS + " where b.id = :id and b.deleted_at is null",
				new MapSqlParameterSource("id", id).addValue("since", Timestamp.from(clock.instant().minus(30, ChronoUnit.DAYS))),
				(rs, i) -> raw(rs));
		if (raws.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return raws.get(0);
	}

	/** The cover's address for the staff screens, with the update time so a new cover is not cached. Null without a cover. */
	static String coverUrl(BookRaw raw) {
		return raw.coverStoredName() == null ? null
				: "/api/v1/staff/shop/books/" + raw.id() + "/cover?v=" + raw.updatedAt().toEpochMilli();
	}

	static String writers(BookRaw raw) {
		return raw.writers() == null ? "" : raw.writers();
	}

	private StaffBookRow row(BookRaw raw, Map<UUID, Price> prices, int lowDefault) {
		return new StaffBookRow(raw.id(), raw.title(), writers(raw), raw.categoryId(), raw.status(), coverUrl(raw), raw.listPrice(),
				prices.get(raw.id()), raw.stockQty(), raw.manualInStock(),
				ShopStock.availability(raw.stockQty(), raw.manualInStock(), raw.lowStockLevel(), lowDefault), raw.lowStockLevel(),
				raw.sold30(), raw.updatedAt());
	}

	private static String stockClause(String stock) {
		if (stock == null || stock.isBlank()) {
			return null;
		}
		return switch (stock.trim().toUpperCase()) {
			case "LOW" -> " and b.stock_qty > 0 and b.stock_qty <= coalesce(b.low_stock_level, :lowDefault)";
			case "OUT" -> " and (b.stock_qty = 0 or (b.stock_qty is null and not b.manual_in_stock))";
			case "COUNTED" -> " and b.stock_qty is not null";
			case "MANUAL" -> " and b.stock_qty is null";
			default -> throw ShopSupport.validation("stock", "Choose LOW, OUT, COUNTED or MANUAL.");
		};
	}

	private static BookRaw raw(ResultSet rs) throws SQLException {
		return new BookRaw(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("subtitle"), rs.getString("language"),
				rs.getObject("category_id", UUID.class), rs.getString("publisher"), rs.getString("edition"),
				rs.getObject("published_year", Integer.class), rs.getString("updated_upto"), rs.getObject("pages", Integer.class),
				rs.getString("isbn"), rs.getString("description"), rs.getString("contents"), rs.getString("aliases"),
				rs.getBigDecimal("list_price"), rs.getBigDecimal("sale_price"), instant(rs, "sale_starts_at"),
				instant(rs, "sale_ends_at"), rs.getBigDecimal("student_price"), rs.getObject("weight_grams", Integer.class),
				rs.getBoolean("own"), rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock"),
				rs.getObject("low_stock_level", Integer.class), rs.getString("status"), rs.getString("cover_stored_name"),
				rs.getString("sample_stored_name"), rs.getString("sample_original_name"), instant(rs, "published_at"),
				instant(rs, "created_at"), instant(rs, "updated_at"), rs.getString("writers"), rs.getLong("sold30"));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
