package com.coachingcenter.api.shop.store;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.store.BookCards.Row;
import com.coachingcenter.api.shop.store.StoreViews.BookPage;
import com.coachingcenter.api.shop.store.StoreViews.Facets;
import com.coachingcenter.api.shop.store.StoreViews.LanguageCount;
import com.coachingcenter.api.shop.store.StoreViews.NameCount;
import com.coachingcenter.api.shop.store.StoreViews.NamedCount;
import com.coachingcenter.api.shop.store.StoreViews.NamedRef;
import com.coachingcenter.api.shop.store.StoreViews.SuggestBook;
import com.coachingcenter.api.shop.store.StoreViews.Suggestions;
import com.coachingcenter.api.shop.store.StoreViews.WriterCount;
import com.coachingcenter.api.shop.store.StoreViews.WriterRef;

/**
 * The public book list: filters, sort, facets, the search (with typo help and search misses) and the suggestions (contracts 3.1).
 * The shown price is the SQL twin of {@code ShopPricing.price} (PLAN section 5), so a price filter and a sort by price agree with the
 * card. {@code ShopBrowseIT} checks that: its cases are worked out again by {@code ShopPricing}.
 *
 * <p>Facets count every filter except their own (contracts 3.1, "faceted" search): picking a category keeps the other categories'
 * counts for the rest of the filters.
 */
@Service
public class BookBrowse {

	public static final int PAGE_SIZE = 24;

	/** Window of the best-seller count (BEST sort, the BEST badge and the BEST storefront section). */
	public static final int BEST_DAYS = 90;

	/** Orders that count as sold: confirmed or later, not returned or cancelled. */
	static final String SOLD_STATUSES = "'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'READY_FOR_PICKUP', 'COLLECTED'";

	static final String BASE = "b.status = 'PUBLISHED' and b.deleted_at is null";

	static final String BEST_SELLERS_SQL = """
			select i.book_id from shop_order_items i
			join shop_orders o on o.id = i.order_id and o.status in (%s) and o.created_at >= :since
			join shop_books b on b.id = i.book_id and %s
			where i.book_id is not null
			group by i.book_id
			order by sum(i.qty) desc, i.book_id
			limit :limit
			""".formatted(SOLD_STATUSES, BASE);

	private static final String NEWEST = "b.published_at desc nulls last, b.id";

	private static final String DISCOUNT = "case when b.list_price > 0 then trunc((b.list_price - pr.shown) * 100 / b.list_price) else 0 end";

	private static final String SALE = "b.list_price > 0 and (b.list_price - pr.shown) * 100 >= b.list_price";

	private static final String BUYABLE = "(b.stock_qty > 0 or (b.stock_qty is null and b.manual_in_stock))";

	private static final String SIMILAR = "word_similarity(:q, b.search_text) > 0.3";

	/** Each book with its shown price (pr) and the units sold in the window (sd). */
	/** Starts on a new line, so it can follow a column list directly. */
	private static final String FROM = "\n" + """
			from shop_books b
			cross join lateral (select greatest(0, least(b.list_price,
			    case when b.sale_price is not null and (b.sale_starts_at is null or b.sale_starts_at <= :now)
			        and (b.sale_ends_at is null or b.sale_ends_at > :now) then b.sale_price else b.list_price end,
			    coalesce((select min(greatest(0, round(b.list_price - case when d.kind = 'PERCENT'
			            then round(b.list_price * d.value / 100, 2) else d.value end)))
			        from shop_discounts d
			        where d.active and d.deleted_at is null and (d.starts_at is null or d.starts_at <= :now)
			            and (d.ends_at is null or d.ends_at > :now)
			            and (d.scope = 'ALL'
			                or (d.scope = 'CATEGORY' and d.target_id = b.category_id)
			                or (d.scope = 'TAG' and exists (select 1 from shop_book_tags bt
			                    where bt.book_id = b.id and bt.tag_id = d.target_id))
			                or (d.scope = 'WRITER' and exists (select 1 from shop_book_writers bw
			                    where bw.book_id = b.id and bw.writer_id = d.target_id))
			                or (d.scope = 'BOOKS' and exists (select 1 from shop_discount_books db
			                    where db.discount_id = d.id and db.book_id = b.id)))), b.list_price),
			    case when :student and b.student_price is not null then b.student_price else b.list_price end
			  )) as shown) pr
			cross join lateral (select coalesce(sum(i.qty), 0) as units from shop_order_items i
			    join shop_orders o on o.id = i.order_id and o.status in (%s) and o.created_at >= :since
			    where i.book_id = b.id) sd
			""".formatted(SOLD_STATUSES);

	private static final List<String> LANGUAGES = List.of("BN", "EN", "BOTH");

	public enum Sort {
		RELEVANCE, NEWEST, BEST, PRICE_ASC, PRICE_DESC, DISCOUNT
	}

	/**
	 * The filters of the list. Strings are trimmed and checked by the controller; {@code sold} is internal (the BEST storefront section
	 * wants only books with sales in the window).
	 */
	public record Filters(String q, List<UUID> category, List<UUID> tag, List<UUID> writer, List<String> publisher, String lang,
			BigDecimal min, BigDecimal max, boolean inStock, boolean sale, boolean own, boolean sold) {

		/** Several values in one filter widen the list (any of them); an empty list is no filter. */
		public Filters {
			category = category == null ? List.of() : List.copyOf(category);
			tag = tag == null ? List.of() : List.copyOf(tag);
			writer = writer == null ? List.of() : List.copyOf(writer);
			publisher = publisher == null ? List.of() : List.copyOf(publisher);
		}

		public static Filters none() {
			return new Filters(null, null, null, null, null, null, null, null, false, false, false, false);
		}

		/** The same filters with the sold-only switch on. */
		public Filters soldOnly() {
			return new Filters(q, category, tag, writer, publisher, lang, min, max, inStock, sale, own, true);
		}

		/** Filters that search only the text. */
		public static Filters text(String q) {
			return new Filters(q, null, null, null, null, null, null, null, false, false, false, false);
		}
	}

	private final NamedParameterJdbcTemplate jdbc;

	private final BookCards cards;

	private final Clock clock;

	public BookBrowse(JdbcTemplate jdbc, BookCards cards, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.cards = cards;
		this.clock = clock;
	}

	/** The sort asked for, or the default: RELEVANCE with a search, else NEWEST. An unknown name is the default. */
	public static Sort sortOf(String raw, boolean hasQuery) {
		if (raw != null) {
			try {
				return Sort.valueOf(raw.trim().toUpperCase(Locale.ROOT));
			}
			catch (IllegalArgumentException exception) {
				// The default below.
			}
		}
		return hasQuery ? Sort.RELEVANCE : Sort.NEWEST;
	}

	/** A search or name as typed: trimmed, at most 100 characters, null when blank. */
	public static String clean(String raw) {
		if (raw == null || raw.isBlank()) {
			return null;
		}
		String trimmed = raw.trim();
		return trimmed.length() > 100 ? trimmed.substring(0, 100) : trimmed;
	}

	/** One page of books with the facets. A search with no results is logged, and gets a "did you mean" when a title is close. */
	public BookPage browse(Filters f, Sort sort, int page, ShopPricing.Context ctx) {
		int safePage = Math.min(Math.max(0, page), 10_000);
		MapSqlParameterSource p = params(f, ctx);
		long total = jdbc.queryForObject("select count(*)" + FROM + where(f, null), p, Long.class);
		List<Row> rows = rowsOf(f, sort, PAGE_SIZE, safePage * PAGE_SIZE, p);
		List<StoreViews.BookCard> items = cards.session(ctx).cards(rows);
		String didYouMean = null;
		if (f.q() != null && total == 0) {
			recordMiss(f.q());
			didYouMean = didYouMean(f.q());
		}
		boolean more = (long) (safePage + 1) * PAGE_SIZE < total;
		return new BookPage(items, total, safePage, more, facets(f, ctx), didYouMean);
	}

	/** The first {@code limit} rows of a filter and sort, with no count and no facets (storefront sections). */
	public List<Row> list(Filters f, Sort sort, int limit, ShopPricing.Context ctx) {
		return rowsOf(f, sort, limit, 0, params(f, ctx));
	}

	/** Up to six books, three writers and three categories for what has been typed. Under two characters there is nothing. */
	public Suggestions suggest(String raw, ShopPricing.Context ctx) {
		String q = clean(raw);
		if (q == null || q.length() < 2) {
			return new Suggestions(List.of(), List.of(), List.of());
		}
		MapSqlParameterSource p = params(Filters.text(q), ctx);
		List<SuggestBook> books = jdbc.query("""
				select b.id, b.title, b.updated_at, b.cover_stored_name is not null as has_cover,
				    (select string_agg(w.name_en, ', ' order by bw.position) from shop_book_writers bw
				       join shop_writers w on w.id = bw.writer_id where bw.book_id = b.id and w.deleted_at is null) as writers
				from shop_books b
				where %s and (b.search_text ilike :like or %s)
				order by case when b.search_text ilike :like then 0 else 1 end, word_similarity(:q, b.search_text) desc, b.id
				limit 6
				""".formatted(BASE, SIMILAR), p, (rs, i) -> {
			UUID id = rs.getObject("id", UUID.class);
			Timestamp updated = rs.getTimestamp("updated_at");
			return new SuggestBook(id, rs.getString("title"), rs.getString("writers") == null ? "" : rs.getString("writers"),
					BookCards.coverUrl(id, rs.getBoolean("has_cover"), updated == null ? null : updated.toInstant()));
		});
		List<WriterRef> writers = jdbc.query("""
				select w.id, w.name_en, w.name_bn from shop_writers w
				where w.deleted_at is null and (w.name_en ilike :like or w.name_bn ilike :like)
				    and exists (select 1 from shop_book_writers bw join shop_books b on b.id = bw.book_id and %s
				        where bw.writer_id = w.id)
				order by w.name_en limit 3
				""".formatted(BASE), p, (rs, i) -> new WriterRef(rs.getObject("id", UUID.class), rs.getString("name_en"),
				rs.getString("name_bn")));
		List<NamedRef> categories = jdbc.query("""
				select c.id, c.title_en, c.title_bn from shop_categories c
				where c.deleted_at is null and (c.title_en ilike :like or c.title_bn ilike :like)
				    and exists (select 1 from shop_books b where b.category_id = c.id and %s)
				order by c.position, c.title_en limit 3
				""".formatted(BASE), p, (rs, i) -> new NamedRef(rs.getObject("id", UUID.class), rs.getString("title_en"),
				rs.getString("title_bn")));
		return new Suggestions(books, writers, categories);
	}

	private List<Row> rowsOf(Filters f, Sort sort, int limit, int offset, MapSqlParameterSource p) {
		p.addValue("limit", limit).addValue("offset", offset);
		return jdbc.query("select " + BookCards.COLUMNS + ", pr.shown, sd.units" + FROM + where(f, null)
				+ " order by " + order(sort, f) + " limit :limit offset :offset", p, (rs, i) -> Row.map(rs));
	}

	private Facets facets(Filters f, ShopPricing.Context ctx) {
		MapSqlParameterSource p = params(f, ctx);
		List<NamedCount> categories = jdbc.query("select c.id, c.title_en, c.title_bn, count(*) as n" + FROM
				+ " join shop_categories c on c.id = b.category_id" + where(f, "category")
				+ " and c.deleted_at is null group by c.id, c.title_en, c.title_bn order by n desc, c.title_en", p,
				(rs, i) -> new NamedCount(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
						rs.getLong("n")));
		List<NamedCount> tags = jdbc.query("select t.id, t.title_en, t.title_bn, count(*) as n" + FROM
				+ " join shop_book_tags bt on bt.book_id = b.id join shop_tags t on t.id = bt.tag_id" + where(f, "tag")
				+ " and t.deleted_at is null group by t.id, t.title_en, t.title_bn order by n desc, t.title_en", p,
				(rs, i) -> new NamedCount(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
						rs.getLong("n")));
		List<WriterCount> writers = jdbc.query("select w.id, w.name_en, w.name_bn, count(*) as n" + FROM
				+ " join shop_book_writers bw on bw.book_id = b.id join shop_writers w on w.id = bw.writer_id"
				+ where(f, "writer") + " and w.deleted_at is null group by w.id, w.name_en, w.name_bn order by n desc, w.name_en"
				+ " limit 50", p, (rs, i) -> new WriterCount(rs.getObject("id", UUID.class), rs.getString("name_en"),
						rs.getString("name_bn"), rs.getLong("n")));
		List<NameCount> publishers = jdbc.query("select b.publisher as name, count(*) as n" + FROM + where(f, "publisher")
				+ " and b.publisher is not null and b.publisher <> '' group by b.publisher order by n desc, b.publisher limit 50",
				p, (rs, i) -> new NameCount(rs.getString("name"), rs.getLong("n")));
		Map<String, Long> languageCounts = languageCounts(f, p);
		List<LanguageCount> languages = LANGUAGES.stream().map(v -> new LanguageCount(v, languageCounts.getOrDefault(v, 0L))).toList();
		Map<String, Object> range = jdbc.queryForMap("select min(pr.shown) as lo, max(pr.shown) as hi" + FROM + where(f, "price"),
				p);
		BigDecimal low = range.get("lo") == null ? BigDecimal.ZERO : (BigDecimal) range.get("lo");
		BigDecimal high = range.get("hi") == null ? BigDecimal.ZERO : (BigDecimal) range.get("hi");
		long inStock = jdbc.queryForObject("select count(*)" + FROM + where(f, "stock") + " and " + BUYABLE, p, Long.class);
		long onSale = jdbc.queryForObject("select count(*)" + FROM + where(f, "sale") + " and " + SALE, p, Long.class);
		long own = jdbc.queryForObject("select count(*)" + FROM + where(f, "own") + " and b.own", p, Long.class);
		return new Facets(categories, tags, writers, publishers, languages, low, high, inStock, onSale, own);
	}

	private Map<String, Long> languageCounts(Filters f, MapSqlParameterSource p) {
		Map<String, Long> counts = new HashMap<>();
		jdbc.query("select b.language, count(*) as n" + FROM + where(f, "lang") + " group by b.language", p, rs -> {
			counts.put(rs.getString("language"), rs.getLong("n"));
		});
		return counts;
	}

	/** Logs a search that found nothing, for the staff to act on (contracts 3.4). The key is the lower-cased text, at most 100. */
	void recordMiss(String q) {
		String key = q.toLowerCase(Locale.ROOT);
		if (key.length() > 100) {
			key = key.substring(0, 100);
		}
		jdbc.update("""
				insert into shop_search_misses (query, count, last_at) values (:query, 1, :now)
				on conflict (query) do update set count = shop_search_misses.count + 1, last_at = excluded.last_at
				""", new MapSqlParameterSource("query", key).addValue("now", Timestamp.from(clock.instant())));
	}

	private String didYouMean(String q) {
		List<String> titles = jdbc.queryForList("""
				select b.title from shop_books b
				where %s and word_similarity(:q, lower(b.title)) > 0.3
				order by word_similarity(:q, lower(b.title)) desc, b.id limit 1
				""".formatted(BASE), new MapSqlParameterSource("q", q.toLowerCase(Locale.ROOT)), String.class);
		return titles.isEmpty() ? null : titles.get(0);
	}

	private static String order(Sort sort, Filters f) {
		return switch (sort) {
			case RELEVANCE -> f.q() == null ? NEWEST
					: "case when b.search_text ilike :like then 0 else 1 end, word_similarity(:q, b.search_text) desc, " + NEWEST;
			case NEWEST -> NEWEST;
			case BEST -> "sd.units desc, " + NEWEST;
			case PRICE_ASC -> "pr.shown asc, " + NEWEST;
			case PRICE_DESC -> "pr.shown desc, " + NEWEST;
			case DISCOUNT -> DISCOUNT + " desc, " + NEWEST;
		};
	}

	/** The WHERE of the list. {@code skip} names the one filter a facet leaves out. */
	private static String where(Filters f, String skip) {
		StringBuilder sql = new StringBuilder(" where ").append(BASE);
		if (f.q() != null) {
			sql.append(" and (b.search_text ilike :like or ").append(SIMILAR).append(')');
		}
		if (!f.category().isEmpty() && !"category".equals(skip)) {
			sql.append(" and b.category_id in (:category)");
		}
		if (!f.tag().isEmpty() && !"tag".equals(skip)) {
			sql.append(" and exists (select 1 from shop_book_tags ft where ft.book_id = b.id and ft.tag_id in (:tag))");
		}
		if (!f.writer().isEmpty() && !"writer".equals(skip)) {
			sql.append(" and exists (select 1 from shop_book_writers fw where fw.book_id = b.id and fw.writer_id in (:writer))");
		}
		if (!f.publisher().isEmpty() && !"publisher".equals(skip)) {
			sql.append(" and b.publisher in (:publisher)");
		}
		if (f.lang() != null && !"lang".equals(skip)) {
			sql.append(" and b.language = :lang");
		}
		if (f.min() != null && !"price".equals(skip)) {
			sql.append(" and pr.shown >= :min");
		}
		if (f.max() != null && !"price".equals(skip)) {
			sql.append(" and pr.shown <= :max");
		}
		if (f.inStock() && !"stock".equals(skip)) {
			sql.append(" and ").append(BUYABLE);
		}
		if (f.sale() && !"sale".equals(skip)) {
			sql.append(" and ").append(SALE);
		}
		if (f.own() && !"own".equals(skip)) {
			sql.append(" and b.own");
		}
		if (f.sold() && !"sold".equals(skip)) {
			sql.append(" and sd.units > 0");
		}
		return sql.toString();
	}

	private static MapSqlParameterSource params(Filters f, ShopPricing.Context ctx) {
		MapSqlParameterSource p = new MapSqlParameterSource()
			.addValue("now", Timestamp.from(ctx.now()))
			.addValue("since", Timestamp.from(ctx.now().minus(BEST_DAYS, ChronoUnit.DAYS)))
			.addValue("student", ctx.student());
		if (f.q() != null) {
			p.addValue("q", f.q().toLowerCase(Locale.ROOT));
			p.addValue("like", "%" + f.q().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%");
		}
		p.addValue("category", f.category()).addValue("tag", f.tag()).addValue("writer", f.writer());
		p.addValue("publisher", f.publisher()).addValue("lang", f.lang());
		p.addValue("min", f.min()).addValue("max", f.max());
		return p;
	}

	public static boolean isLanguage(String value) {
		return value != null && Set.of("BN", "EN", "BOTH").contains(value);
	}

}
