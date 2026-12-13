package com.coachingcenter.api.shop;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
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
import org.springframework.transaction.annotation.Transactional;

/**
 * The one place a book's price is worked out (PLAN section 5). The price shown is the lowest of: the list price; the book's sale price
 * while its dates hold; the best active campaign covering the book, rounded to whole taka; and the student price, when the setting is
 * on and the buyer is a student of the centre. Build one {@link Context} per request and reuse it.
 */
@Component
public class ShopPricing {

	public static final String LIST = "LIST";

	public static final String SALE = "SALE";

	public static final String CAMPAIGN = "CAMPAIGN";

	public static final String STUDENT = "STUDENT";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopSettings settings;

	private final Clock clock;

	public ShopPricing(JdbcTemplate jdbc, ShopSettings settings, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.settings = settings;
		this.clock = clock;
	}

	/** What a buyer pays for one copy. {@code endsAt} is set when a sale or campaign price ends on a date. */
	public record Price(BigDecimal price, BigDecimal listPrice, int discountPercent, String source, Instant endsAt) {
	}

	/** A campaign that is active now, with the books it names when its scope is BOOKS. */
	public record Campaign(String kind, BigDecimal value, String scope, UUID targetId, Set<UUID> bookIds, Instant endsAt) {
	}

	/** "Now", whether the caller gets the student price, and the campaigns running now. */
	public record Context(Instant now, boolean student, List<Campaign> campaigns) {
	}

	/** The prices of a book row, plus what the campaigns match on. */
	public record BookPriceRow(UUID bookId, BigDecimal listPrice, BigDecimal salePrice, Instant saleStartsAt, Instant saleEndsAt,
			BigDecimal studentPrice, UUID categoryId, Set<UUID> tagIds, Set<UUID> writerIds) {
	}

	/** The context for a caller; {@code userId} is null for a visitor. */
	@Transactional(readOnly = true)
	public Context context(UUID userId) {
		Instant now = clock.instant();
		boolean student = userId != null && settings.get().studentPriceEnabled() && isCentreStudent(userId, now);
		return new Context(now, student, campaigns(now));
	}

	/** An enrolment on a paid course that is neither revoked nor ended, or an onboarded offline admission. */
	private boolean isCentreStudent(UUID userId, Instant now) {
		Boolean found = jdbc.queryForObject("""
				select exists (select 1 from lms_enrolments e where e.student_id = :user and e.revoked_at is null
				      and e.plan <> 'FREE' and (e.access_ends_at is null or e.access_ends_at > :now))
				  or exists (select 1 from offline_admissions a where a.student_id = :user and a.status = 'ONBOARDED')
				""", new MapSqlParameterSource("user", userId).addValue("now", Timestamp.from(now)), Boolean.class);
		return Boolean.TRUE.equals(found);
	}

	private List<Campaign> campaigns(Instant now) {
		MapSqlParameterSource params = new MapSqlParameterSource("now", Timestamp.from(now));
		Map<UUID, Set<UUID>> books = links("""
				select db.discount_id, db.book_id from shop_discount_books db
				  join shop_discounts d on d.id = db.discount_id
				where d.active and d.deleted_at is null
				""", params);
		return jdbc.query("""
				select id, kind, value, scope, target_id, ends_at from shop_discounts
				where active and deleted_at is null and (starts_at is null or starts_at <= :now) and (ends_at is null or ends_at > :now)
				""", params, (rs, i) -> {
			UUID id = rs.getObject("id", UUID.class);
			Timestamp ends = rs.getTimestamp("ends_at");
			return new Campaign(rs.getString("kind"), rs.getBigDecimal("value"), rs.getString("scope"),
					rs.getObject("target_id", UUID.class), books.getOrDefault(id, Set.of()), ends == null ? null : ends.toInstant());
		});
	}

	/** The prices of several books, loaded in bulk. Ids of missing or deleted books are absent from the answer. */
	@Transactional(readOnly = true)
	public Map<UUID, Price> prices(Collection<UUID> bookIds, Context context) {
		Map<UUID, Price> prices = new HashMap<>();
		for (BookPriceRow row : rows(bookIds)) {
			prices.put(row.bookId(), price(row, context));
		}
		return prices;
	}

	/** The price rows of several books, with their tags and writers. */
	@Transactional(readOnly = true)
	public List<BookPriceRow> rows(Collection<UUID> bookIds) {
		if (bookIds == null || bookIds.isEmpty()) {
			return List.of();
		}
		MapSqlParameterSource params = new MapSqlParameterSource("ids", bookIds);
		Map<UUID, Set<UUID>> tags = links("select book_id, tag_id from shop_book_tags where book_id in (:ids)", params);
		Map<UUID, Set<UUID>> writers = links("select book_id, writer_id from shop_book_writers where book_id in (:ids)", params);
		return jdbc.query("""
				select id, list_price, sale_price, sale_starts_at, sale_ends_at, student_price, category_id from shop_books
				where id in (:ids) and deleted_at is null
				""", params, (rs, i) -> {
			UUID id = rs.getObject("id", UUID.class);
			Timestamp starts = rs.getTimestamp("sale_starts_at");
			Timestamp ends = rs.getTimestamp("sale_ends_at");
			return new BookPriceRow(id, rs.getBigDecimal("list_price"), rs.getBigDecimal("sale_price"),
					starts == null ? null : starts.toInstant(), ends == null ? null : ends.toInstant(),
					rs.getBigDecimal("student_price"), rs.getObject("category_id", UUID.class), tags.getOrDefault(id, Set.of()),
					writers.getOrDefault(id, Set.of()));
		});
	}

	private Map<UUID, Set<UUID>> links(String sql, MapSqlParameterSource params) {
		Map<UUID, Set<UUID>> found = new HashMap<>();
		jdbc.query(sql, params, rs -> {
			found.computeIfAbsent(rs.getObject(1, UUID.class), key -> new HashSet<>()).add(rs.getObject(2, UUID.class));
		});
		return found;
	}

	/** The price of one row in a context. */
	public Price price(BookPriceRow row, Context context) {
		BigDecimal list = row.listPrice();
		List<Price> offers = new ArrayList<>();
		if (row.salePrice() != null && (row.saleStartsAt() == null || !row.saleStartsAt().isAfter(context.now()))
				&& (row.saleEndsAt() == null || row.saleEndsAt().isAfter(context.now()))) {
			offers.add(new Price(row.salePrice(), list, 0, SALE, row.saleEndsAt()));
		}
		for (Campaign campaign : context.campaigns()) {
			if (covers(campaign, row)) {
				offers.add(new Price(discounted(list, campaign), list, 0, CAMPAIGN, campaign.endsAt()));
			}
		}
		if (context.student() && row.studentPrice() != null) {
			offers.add(new Price(row.studentPrice(), list, 0, STUDENT, null));
		}
		Price best = new Price(list, list, 0, LIST, null);
		for (Price offer : offers) {
			if (offer.price().compareTo(best.price()) < 0) {
				best = offer;
			}
		}
		BigDecimal price = best.price().max(BigDecimal.ZERO);
		return new Price(price, list, percentOff(list, price), best.source(), best.endsAt());
	}

	private static boolean covers(Campaign campaign, BookPriceRow row) {
		return switch (campaign.scope()) {
			case "ALL" -> true;
			case "CATEGORY" -> campaign.targetId() != null && campaign.targetId().equals(row.categoryId());
			case "TAG" -> campaign.targetId() != null && row.tagIds().contains(campaign.targetId());
			case "WRITER" -> campaign.targetId() != null && row.writerIds().contains(campaign.targetId());
			case "BOOKS" -> campaign.bookIds().contains(row.bookId());
			default -> false;
		};
	}

	private static BigDecimal discounted(BigDecimal list, Campaign campaign) {
		BigDecimal off = "PERCENT".equals(campaign.kind())
				? list.multiply(campaign.value()).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
				: campaign.value();
		return list.subtract(off).setScale(0, RoundingMode.HALF_UP).max(BigDecimal.ZERO);
	}

	/** Rounded down, so "10% off" never overstates the saving. */
	public static int percentOff(BigDecimal list, BigDecimal price) {
		if (list == null || list.signum() <= 0 || price.compareTo(list) >= 0) {
			return 0;
		}
		return list.subtract(price).multiply(BigDecimal.valueOf(100)).divide(list, 0, RoundingMode.DOWN).intValue();
	}

}
