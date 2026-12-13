package com.coachingcenter.api.shop.store;

import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.store.StoreViews.BookCard;
import com.coachingcenter.api.shop.store.StoreViews.Rating;
import com.coachingcenter.api.shop.store.StoreViews.WriterRef;

/**
 * Turns book rows into {@link BookCard}s (contracts 4). One {@link Session} is made per request, so the caller's prices, the
 * settings and the best sellers are loaded once, and the writers and ratings are loaded in bulk for each list of rows.
 */
@Component
public class BookCards {

	/** The columns of a card row, with the {@code b} alias of {@code shop_books}. */
	public static final String COLUMNS = """
			b.id, b.title, b.subtitle, b.language, b.publisher, b.category_id, b.own, b.stock_qty, b.manual_in_stock,
			b.low_stock_level, b.published_at, b.cover_stored_name is not null as has_cover, b.updated_at""";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopPricing pricing;

	private final ShopSettings settings;

	private final Clock clock;

	public BookCards(JdbcTemplate jdbc, ShopPricing pricing, ShopSettings settings, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.pricing = pricing;
		this.settings = settings;
		this.clock = clock;
	}

	/** The card facts of one book, as {@link #COLUMNS} reads them. */
	public record Row(UUID id, String title, String subtitle, String language, String publisher, UUID categoryId, boolean own,
			Integer stockQty, boolean manualInStock, Integer lowStockLevel, Instant publishedAt, boolean hasCover, Instant updatedAt) {

		public static Row map(ResultSet rs) throws SQLException {
			Timestamp published = rs.getTimestamp("published_at");
			Timestamp updated = rs.getTimestamp("updated_at");
			return new Row(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("subtitle"),
					rs.getString("language"), rs.getString("publisher"), rs.getObject("category_id", UUID.class),
					rs.getBoolean("own"), rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock"),
					rs.getObject("low_stock_level", Integer.class), published == null ? null : published.toInstant(),
					rs.getBoolean("has_cover"), updated == null ? null : updated.toInstant());
		}
	}

	/** A card builder for one request. Built from the caller's price context. */
	public Session session(ShopPricing.Context context) {
		return new Session(context, settings.get());
	}

	/** The cover address of a book, with the update time as the cache key. */
	public static String coverUrl(UUID id, boolean hasCover, Instant updatedAt) {
		if (!hasCover) {
			return null;
		}
		long version = updatedAt == null ? 0 : updatedAt.toEpochMilli();
		return "/api/v1/public/shop/books/" + id + "/cover?v=" + version;
	}

	public final class Session {

		private final ShopPricing.Context context;

		private final ShopSettings.Values values;

		private Set<UUID> bestSellers;

		private Session(ShopPricing.Context context, ShopSettings.Values values) {
			this.context = context;
			this.values = values;
		}

		public ShopPricing.Context context() {
			return context;
		}

		public ShopSettings.Values values() {
			return values;
		}

		/** The cards of rows, in the same order. Rows whose book has gone are left out. */
		public List<BookCard> cards(List<Row> rows) {
			if (rows.isEmpty()) {
				return List.of();
			}
			List<UUID> ids = rows.stream().map(Row::id).toList();
			Map<UUID, ShopPricing.Price> prices = pricing.prices(ids, context);
			Map<UUID, List<WriterRef>> writers = writersOf(ids);
			Map<UUID, Rating> ratings = ratingsOf(ids);
			List<BookCard> cards = new ArrayList<>();
			for (Row row : rows) {
				ShopPricing.Price price = prices.get(row.id());
				if (price != null) {
					cards.add(card(row, price, writers.getOrDefault(row.id(), List.of()), ratings.get(row.id())));
				}
			}
			return cards;
		}

		private BookCard card(Row row, ShopPricing.Price price, List<WriterRef> writers, Rating rating) {
			String availability = ShopStock.availability(row.stockQty(), row.manualInStock(), row.lowStockLevel(),
					values.lowStockDefault());
			boolean low = ShopStock.LOW.equals(availability);
			List<String> badges = new ArrayList<>();
			if (isNew(row)) {
				badges.add("NEW");
			}
			if (best().contains(row.id())) {
				badges.add("BEST");
			}
			if (price.discountPercent() > 0) {
				badges.add("SALE");
			}
			if (row.own()) {
				badges.add("OWN");
			}
			if (low) {
				badges.add("LOW");
			}
			return new BookCard(row.id(), row.title(), row.subtitle(), row.language(), writers, row.publisher(),
					coverUrl(row.id(), row.hasCover(), row.updatedAt()), price, availability,
					low ? row.stockQty() : null, badges, rating, row.own(), row.categoryId());
		}

		private boolean isNew(Row row) {
			if (row.publishedAt() == null) {
				return false;
			}
			return !row.publishedAt().isBefore(context.now().minus(values.newDays(), ChronoUnit.DAYS));
		}

		/** The books among the top {@code bestCount} by units sold in the last 90 days (loaded once per request). */
		private Set<UUID> best() {
			if (bestSellers == null) {
				bestSellers = new HashSet<>();
				MapSqlParameterSource params = new MapSqlParameterSource("since",
						Timestamp.from(context.now().minus(BookBrowse.BEST_DAYS, ChronoUnit.DAYS)))
					.addValue("limit", values.bestCount());
				bestSellers.addAll(jdbc.queryForList(BookBrowse.BEST_SELLERS_SQL, params, UUID.class));
			}
			return bestSellers;
		}

		private Map<UUID, List<WriterRef>> writersOf(Collection<UUID> ids) {
			Map<UUID, List<WriterRef>> writers = new HashMap<>();
			jdbc.query("""
					select bw.book_id, w.id, w.name_en, w.name_bn from shop_book_writers bw
					join shop_writers w on w.id = bw.writer_id
					where bw.book_id in (:ids) and w.deleted_at is null
					order by bw.book_id, bw.position, w.name_en
					""", new MapSqlParameterSource("ids", ids), rs -> {
				writers.computeIfAbsent(rs.getObject("book_id", UUID.class), key -> new ArrayList<>())
					.add(new WriterRef(rs.getObject("id", UUID.class), rs.getString("name_en"), rs.getString("name_bn")));
			});
			return writers;
		}

		/** Ratings are on cards only when reviews are on and shown on cards. Only approved reviews count. */
		private Map<UUID, Rating> ratingsOf(Collection<UUID> ids) {
			Map<UUID, Rating> ratings = new HashMap<>();
			if (!values.reviewsEnabled() || !values.reviewsOnCards()) {
				return ratings;
			}
			jdbc.query("""
					select book_id, avg(rating) as average, count(*) as total from shop_reviews
					where status = 'APPROVED' and book_id in (:ids) group by book_id
					""", new MapSqlParameterSource("ids", ids), rs -> {
				long total = rs.getLong("total");
				if (total > 0) {
					double average = rs.getBigDecimal("average").setScale(1, RoundingMode.HALF_UP).doubleValue();
					ratings.put(rs.getObject("book_id", UUID.class), new Rating(average, total));
				}
			});
			return ratings;
		}

	}

}
