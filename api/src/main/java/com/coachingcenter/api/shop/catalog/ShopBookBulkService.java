package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopRestock;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.BookRaw;

/**
 * Bulk actions on many books at once (contracts 3.3). Each action has its own permission, checked before anything changes; a book
 * that the action can't apply to (for example a book without a price to publish) is skipped, and only the books changed are counted
 * and audited, one {@code SHOP_BOOK_BULK_<ACTION>} row each.
 */
@Service
public class ShopBookBulkService {

	/** The answer: how many books changed. */
	public record Changed(int changed) {
	}

	/** One bulk request. {@code categoryId} is for CATEGORY; {@code percent} and the dates for SALE_PERCENT. */
	public record BulkInput(List<UUID> ids, String action, UUID categoryId, Integer percent, String startsAt, String endsAt) {
	}

	private static final int MAX_BOOKS = 500;

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final ShopRestock restock;

	private final ShopStock stock;

	private final ShopBookQueries queries;

	private final ShopNotices notices;

	public ShopBookBulkService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, ShopRestock restock, ShopStock stock,
			ShopBookQueries queries, ShopNotices notices) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.restock = restock;
		this.stock = stock;
		this.queries = queries;
		this.notices = notices;
	}

	@Transactional
	public Changed apply(BulkInput input) {
		if (input == null || input.ids() == null || input.ids().isEmpty()) {
			throw ShopSupport.validation("ids", "Choose books first.");
		}
		List<UUID> ids = List.copyOf(new LinkedHashSet<>(input.ids()));
		if (ids.size() > MAX_BOOKS) {
			throw ShopSupport.validation("ids", "Use at most " + MAX_BOOKS + " books at once.");
		}
		String action = input.action() == null ? "" : input.action().trim().toUpperCase();
		int changed = 0;
		switch (action) {
			case "PUBLISH", "HIDE" -> {
				access.require(Permissions.SHOP_PUBLISH);
				for (UUID id : ids) {
					changed += "PUBLISH".equals(action) ? publish(id) : hide(id);
				}
			}
			case "CATEGORY" -> {
				access.require(Permissions.SHOP_EDIT);
				UUID categoryId = requireCategory(input.categoryId());
				for (UUID id : ids) {
					changed += category(id, categoryId);
				}
			}
			case "SALE_PERCENT" -> {
				access.require(Permissions.SHOP_MONEY);
				int percent = percent(input.percent());
				Instant start = CatalogSupport.start(input.startsAt(), "startsAt");
				Instant end = CatalogSupport.end(input.endsAt(), "endsAt");
				if (start != null && end != null && !start.isBefore(end)) {
					throw ShopErrors.refuse("saleDates");
				}
				for (UUID id : ids) {
					changed += sale(id, percent, start, end);
				}
				if (changed > 0) {
					notices.bulkPrice(changed, percent, ShopSupport.actorId());
				}
			}
			case "CLEAR_SALE" -> {
				access.require(Permissions.SHOP_MONEY);
				for (UUID id : ids) {
					changed += clearSale(id);
				}
				if (changed > 0) {
					notices.bulkPrice(changed, null, ShopSupport.actorId());
				}
			}
			default -> throw ShopSupport.validation("action", "Choose publish, hide, category, sale percent or clear sale.");
		}
		return new Changed(changed);
	}

	/** Publishes a book that has a category and a price above zero, and is not already published. Returns 1 when changed. */
	private int publish(UUID id) {
		BookRaw book = lockLive(id);
		if (book == null || ShopBookService.PUBLISHED.equals(book.status()) || book.listPrice().signum() <= 0
				|| book.categoryId() == null) {
			return 0;
		}
		jdbc.update("update shop_books set status = ?, published_at = coalesce(published_at, now()), updated_by = ?, updated_at = now()"
				+ " where id = ?", ShopBookService.PUBLISHED, ShopSupport.actorId(), id);
		if (ShopStock.buyable(book.stockQty(), book.manualInStock())) {
			restock.bookAvailable(id);
		}
		return record("PUBLISH", id);
	}

	private int hide(UUID id) {
		BookRaw book = lockLive(id);
		if (book == null || !ShopBookService.PUBLISHED.equals(book.status())) {
			return 0;
		}
		jdbc.update("update shop_books set status = ?, updated_by = ?, updated_at = now() where id = ?", ShopBookService.HIDDEN,
				ShopSupport.actorId(), id);
		return record("HIDE", id);
	}

	private int category(UUID id, UUID categoryId) {
		BookRaw book = lockLive(id);
		if (book == null || Objects.equals(book.categoryId(), categoryId)) {
			return 0;
		}
		jdbc.update("update shop_books set category_id = ?, updated_by = ?, updated_at = now() where id = ?", categoryId,
				ShopSupport.actorId(), id);
		return record("CATEGORY", id);
	}

	/** The sale price is the list price less the percent, in whole taka; a sale that is not below the list price is skipped. */
	private int sale(UUID id, int percent, Instant start, Instant end) {
		BookRaw book = lockLive(id);
		if (book == null || book.listPrice().signum() <= 0) {
			return 0;
		}
		BigDecimal off = book.listPrice().multiply(BigDecimal.valueOf(percent)).divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP);
		BigDecimal sale = book.listPrice().subtract(off);
		if (sale.compareTo(book.listPrice()) >= 0 || sale.signum() < 0) {
			return 0;
		}
		jdbc.update("""
				update shop_books set sale_price = ?, sale_starts_at = ?, sale_ends_at = ?, updated_by = ?, updated_at = now()
				where id = ?
				""", sale, start == null ? null : Timestamp.from(start), end == null ? null : Timestamp.from(end), ShopSupport.actorId(), id);
		return record("SALE_PERCENT", id);
	}

	private int clearSale(UUID id) {
		BookRaw book = lockLive(id);
		if (book == null || book.salePrice() == null) {
			return 0;
		}
		jdbc.update("""
				update shop_books set sale_price = null, sale_starts_at = null, sale_ends_at = null, updated_by = ?, updated_at = now()
				where id = ?
				""", ShopSupport.actorId(), id);
		return record("CLEAR_SALE", id);
	}

	/** Locks a live book and reads it, or returns null when it is missing or deleted (the action skips it). */
	private BookRaw lockLive(UUID id) {
		List<UUID> rows = jdbc.queryForList("select id from shop_books where id = ? and deleted_at is null for update", UUID.class, id);
		return rows.isEmpty() ? null : queries.raw(id);
	}

	private int record(String action, UUID id) {
		audit.record("SHOP_BOOK_BULK_" + action, ShopBookService.ENTITY, id);
		return 1;
	}

	private UUID requireCategory(UUID categoryId) {
		if (categoryId == null) {
			throw ShopSupport.validation("categoryId", "Choose a category.");
		}
		Long found = jdbc.queryForObject("select count(*) from shop_categories where id = ? and deleted_at is null", Long.class, categoryId);
		if (found == null || found == 0) {
			throw ShopSupport.validation("categoryId", "Choose one from the list.");
		}
		return categoryId;
	}

	private static int percent(Integer percent) {
		if (percent == null || percent < 1 || percent > 90) {
			throw ShopSupport.validation("percent", "Use 1 to 90 percent.");
		}
		return percent;
	}

}
