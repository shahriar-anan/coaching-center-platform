package com.coachingcenter.api.shop.engage;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Reviews of a printed book, as the admin configures them (PLAN D10): on or off; buyers only or any signed-in user; approval first or
 * published at once; text allowed or stars only. The public list shows approved reviews, featured first, and the caller's own review
 * in any status. A student writes one review per book and may replace it; deleting it is their own choice.
 */
@Service
public class ShopReviewService {

	/** Approved reviews per page. */
	static final int PAGE_SIZE = 10;

	static final int MAX_BODY = 2000;

	/** The author's shown name: the student's profile name, else the admin's, else a neutral word (as the blog comments). */
	static final String AUTHOR_NAME = """
			coalesce((select sp.full_name from student_profiles sp where sp.user_id = r.user_id),
			         (select ap.full_name from admin_profiles ap where ap.user_id = r.user_id), 'Member')
			""";

	private static final String SELECT = """
			select r.id, r.user_id, r.rating, r.body, r.status, r.featured, r.created_at, %s as author_name
			from shop_reviews r
			""".formatted(AUTHOR_NAME);

	private static final String UPSERT = """
			insert into shop_reviews (id, book_id, user_id, rating, body, status, featured, created_at, updated_at)
			values (?, ?, ?, ?, ?, ?, false, now(), now())
			on conflict (book_id, user_id) do update set rating = excluded.rating, body = excluded.body,
			    status = case when shop_reviews.status = 'HIDDEN' then 'HIDDEN' else excluded.status end, featured = false, updated_at = now()
			""";

	private final JdbcTemplate jdbc;

	private final ShopSettings settings;

	private final ShopNotices notices;

	public ShopReviewService(JdbcTemplate jdbc, ShopSettings settings, ShopNotices notices) {
		this.jdbc = jdbc;
		this.settings = settings;
		this.notices = notices;
	}

	/** One review as the book page shows it. {@code mine} is true for the caller's own review. */
	public record Review(UUID id, int rating, String body, String authorName, Instant createdAt, boolean mine, boolean featured,
			String status) {
	}

	/** The stars summary over approved reviews; {@code histogram} runs 1 star to 5 stars. */
	public record Summary(double average, int count, List<Integer> histogram) {
	}

	/** {@code can}: YES, SIGN_IN (a visitor), NOT_BUYER (buyers only, and the caller has not bought the book) or OFF. */
	public record ReviewPage(Summary summary, List<Review> items, boolean hasMore, String can, boolean textAllowed) {
	}

	public record ReviewInput(Integer rating, String body) {
	}

	/** The approved reviews of a published book, plus the caller's own when it is pending or hidden (on the first page). */
	@Transactional(readOnly = true)
	public ReviewPage list(UUID bookId, int page) {
		EngageSupport.requirePublished(jdbc, bookId);
		ShopSettings.Values values = settings.get();
		UUID me = ShopSupport.actorIdOrNull();
		List<Review> items = new ArrayList<>();
		if (page <= 0 && me != null) {
			Review own = own(bookId, me);
			if (own != null && !"APPROVED".equals(own.status())) {
				items.add(own);
			}
		}
		List<Review> approved = jdbc.query(SELECT + """
				where r.book_id = ? and r.status = 'APPROVED'
				order by r.featured desc, r.created_at desc, r.id limit ? offset ?
				""", (rs, i) -> row(rs, me), bookId, PAGE_SIZE + 1, Math.max(0, page) * PAGE_SIZE);
		boolean more = approved.size() > PAGE_SIZE;
		items.addAll(more ? approved.subList(0, PAGE_SIZE) : approved);
		return new ReviewPage(summary(bookId), items, more, can(values, me, bookId), values.reviewsText());
	}

	/** Creates the caller's review, or replaces it. The status follows the admin's moderation setting. */
	@Transactional
	public Review write(UUID bookId, ReviewInput input) {
		UUID me = ShopSupport.actorId();
		EngageSupport.requirePublished(jdbc, bookId);
		ShopSettings.Values values = settings.get();
		if (!values.reviewsEnabled()) {
			throw ShopErrors.refuse("reviewsOff");
		}
		if (input == null || input.rating() == null || input.rating() < 1 || input.rating() > 5) {
			throw ShopSupport.validation("rating", "Choose 1 to 5 stars.");
		}
		String body = ShopSupport.text(input.body(), "body", MAX_BODY, false);
		if (body != null && !values.reviewsText()) {
			throw ShopErrors.refuse("reviewTextOff");
		}
		if ("BUYERS".equals(values.reviewsWho()) && !hasBought(me, bookId)) {
			throw ShopErrors.refuse("reviewNotBuyer");
		}
		String status = "PUBLISH_AT_ONCE".equals(values.reviewsModeration()) ? "APPROVED" : "PENDING";
		jdbc.update(UPSERT, UUID.randomUUID(), bookId, me, input.rating(), body, status);
		if ("PENDING".equals(status)) {
			UUID reviewId = jdbc.queryForObject("select id from shop_reviews where book_id = ? and user_id = ?", UUID.class, bookId, me);
			notices.reviewWaiting(reviewId);
		}
		return own(bookId, me);
	}

	/** Deletes the caller's own review of a book, unless the staff hid it. Nothing to delete is not an error. */
	@Transactional
	public void deleteOwn(UUID bookId) {
		UUID me = ShopSupport.actorId();
		// A review the staff hid stays, so deleting and writing again cannot bring it back past the moderation.
		jdbc.update("delete from shop_reviews where book_id = ? and user_id = ? and status <> 'HIDDEN'", bookId, me);
	}

	/** Whether a book's reviews are open to the caller: OFF, SIGN_IN, NOT_BUYER or YES. */
	private String can(ShopSettings.Values values, UUID me, UUID bookId) {
		if (!values.reviewsEnabled()) {
			return "OFF";
		}
		if (me == null) {
			return "SIGN_IN";
		}
		if ("BUYERS".equals(values.reviewsWho()) && !hasBought(me, bookId)) {
			return "NOT_BUYER";
		}
		return "YES";
	}

	/** Has the student a delivered or collected order with this book, alone or inside a set? */
	boolean hasBought(UUID userId, UUID bookId) {
		Boolean found = jdbc.queryForObject("""
				select exists (select 1 from shop_orders o join shop_order_items i on i.order_id = o.id
				  where o.user_id = ? and o.status in ('DELIVERED', 'COLLECTED')
				    and (i.book_id = ? or i.set_id in (select sb.set_id from shop_set_books sb where sb.book_id = ?)))
				""", Boolean.class, userId, bookId, bookId);
		return Boolean.TRUE.equals(found);
	}

	private Summary summary(UUID bookId) {
		int[] stars = new int[5];
		jdbc.query("select rating, count(*) from shop_reviews where book_id = ? and status = 'APPROVED' group by rating", rs -> {
			stars[rs.getInt(1) - 1] = rs.getInt(2);
		}, bookId);
		int count = 0;
		long total = 0;
		List<Integer> histogram = new ArrayList<>();
		for (int i = 0; i < stars.length; i++) {
			count += stars[i];
			total += (long) (i + 1) * stars[i];
			histogram.add(stars[i]);
		}
		double average = count == 0 ? 0 : BigDecimal.valueOf(total).divide(BigDecimal.valueOf(count), 1, RoundingMode.HALF_UP)
			.doubleValue();
		return new Summary(average, count, histogram);
	}

	private Review own(UUID bookId, UUID me) {
		List<Review> rows = jdbc.query(SELECT + " where r.book_id = ? and r.user_id = ?", (rs, i) -> row(rs, me), bookId, me);
		return rows.isEmpty() ? null : rows.get(0);
	}

	private static Review row(ResultSet rs, UUID me) throws SQLException {
		UUID author = rs.getObject("user_id", UUID.class);
		return new Review(rs.getObject("id", UUID.class), rs.getInt("rating"), rs.getString("body"), rs.getString("author_name"),
				rs.getTimestamp("created_at").toInstant(), me != null && me.equals(author), rs.getBoolean("featured"),
				rs.getString("status"));
	}

}
