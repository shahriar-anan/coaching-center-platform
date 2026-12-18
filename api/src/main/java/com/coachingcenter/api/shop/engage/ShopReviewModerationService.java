package com.coachingcenter.api.shop.engage;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/**
 * Staff moderation of reviews. Both admins approve, hide and feature a review (SHOP_EDIT); only the Master Admin deletes one
 * (SHOP_DELETE). Every change is written to the audit log.
 */
@Service
public class ShopReviewModerationService {

	/** Reviews per page on the staff list. */
	static final int STAFF_PAGE_SIZE = 50;

	static final String ENTITY = "SHOP_REVIEW";

	private static final String SELECT = """
			select r.id, r.user_id, r.rating, r.body, r.status, r.featured, r.created_at, r.book_id, b.title as book_title,
			       %s as author_name
			from shop_reviews r join shop_books b on b.id = r.book_id
			""".formatted(ShopReviewService.AUTHOR_NAME);

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopNotices notices;

	public ShopReviewModerationService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopNotices notices) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.notices = notices;
	}

	/** One review on the staff list, with its book. {@code mine} is true when the caller wrote it. */
	public record StaffReview(UUID id, int rating, String body, String authorName, Instant createdAt, boolean mine, boolean featured,
			String status, UUID bookId, String bookTitle, UUID userId) {
	}

	public record StaffReviewPage(List<StaffReview> items, long total, int page, boolean hasMore) {
	}

	/** The reviews, newest first. {@code status} is PENDING, APPROVED or HIDDEN, or null for all; {@code bookId} narrows to one book. */
	@Transactional(readOnly = true)
	public StaffReviewPage list(String status, UUID bookId, int page) {
		access.require(Permissions.SHOP_VIEW);
		if (status != null && !List.of("PENDING", "APPROVED", "HIDDEN").contains(status)) {
			throw ShopSupport.validation("status", "Choose PENDING, APPROVED or HIDDEN.");
		}
		List<Object> filters = new ArrayList<>();
		StringBuilder where = new StringBuilder(" where 1 = 1");
		if (status != null) {
			where.append(" and r.status = ?");
			filters.add(status);
		}
		if (bookId != null) {
			where.append(" and r.book_id = ?");
			filters.add(bookId);
		}
		UUID me = ShopSupport.actorIdOrNull();
		int safePage = Math.max(0, page);
		List<Object> args = new ArrayList<>(filters);
		args.add(STAFF_PAGE_SIZE + 1);
		args.add(safePage * STAFF_PAGE_SIZE);
		List<StaffReview> rows = jdbc.query(SELECT + where + " order by r.created_at desc, r.id limit ? offset ?",
				(rs, i) -> row(rs, me), args.toArray());
		boolean more = rows.size() > STAFF_PAGE_SIZE;
		Long total = jdbc.queryForObject("select count(*) from shop_reviews r" + where, Long.class, filters.toArray());
		return new StaffReviewPage(more ? rows.subList(0, STAFF_PAGE_SIZE) : rows, total == null ? 0 : total, safePage, more);
	}

	@Transactional
	public StaffReview approve(UUID reviewId) {
		access.require(Permissions.SHOP_EDIT);
		StaffReview saved = setStatus(reviewId, "APPROVED", "SHOP_REVIEW_APPROVED");
		notices.done(StaffTasks.bookReview(reviewId));
		return saved;
	}

	@Transactional
	public StaffReview hide(UUID reviewId) {
		access.require(Permissions.SHOP_EDIT);
		StaffReview saved = setStatus(reviewId, "HIDDEN", "SHOP_REVIEW_HIDDEN");
		notices.done(StaffTasks.bookReview(reviewId));
		return saved;
	}

	/** Marks a review as featured (shown first on the book page), or clears the mark. */
	@Transactional
	public StaffReview feature(UUID reviewId, boolean featured) {
		access.require(Permissions.SHOP_EDIT);
		int changed = jdbc.update("update shop_reviews set featured = ?, updated_at = now() where id = ?", featured, reviewId);
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		audit.record("SHOP_REVIEW_FEATURED", ENTITY, reviewId);
		return one(reviewId);
	}

	@Transactional
	public void delete(UUID reviewId) {
		access.require(Permissions.SHOP_DELETE);
		int changed = jdbc.update("delete from shop_reviews where id = ?", reviewId);
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		audit.record("SHOP_REVIEW_DELETED", ENTITY, reviewId);
		notices.done(StaffTasks.bookReview(reviewId));
	}

	private StaffReview setStatus(UUID reviewId, String status, String action) {
		int changed = jdbc.update("update shop_reviews set status = ?, updated_at = now() where id = ?", status, reviewId);
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		audit.record(action, ENTITY, reviewId);
		return one(reviewId);
	}

	private StaffReview one(UUID reviewId) {
		List<StaffReview> rows = jdbc.query(SELECT + " where r.id = ?", (rs, i) -> row(rs, ShopSupport.actorIdOrNull()), reviewId);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private static StaffReview row(ResultSet rs, UUID me) throws SQLException {
		UUID author = rs.getObject("user_id", UUID.class);
		return new StaffReview(rs.getObject("id", UUID.class), rs.getInt("rating"), rs.getString("body"),
				rs.getString("author_name"), rs.getTimestamp("created_at").toInstant(), me != null && me.equals(author),
				rs.getBoolean("featured"), rs.getString("status"), rs.getObject("book_id", UUID.class), rs.getString("book_title"),
				author);
	}

}
