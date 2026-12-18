package com.coachingcenter.api.shop.catalog;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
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
 * Discount campaigns (contracts 3.3, PLAN section 5): a percent or a fixed amount off the list price, over every book, a category, a tag,
 * a writer or picked books, with optional dates. Every change needs MONEY. {@code ShopPricing} applies them to the price; this service
 * only keeps the rows.
 */
@Service
public class ShopDiscountService {

	static final String ENTITY = "SHOP_DISCOUNT";

	/** One campaign. {@code bookIds} is set for the BOOKS scope only; {@code books} counts the published books it covers now. */
	public record Discount(UUID id, String title, String kind, BigDecimal value, String scope, UUID targetId, List<UUID> bookIds,
			Instant startsAt, Instant endsAt, boolean active, long books) {
	}

	/** What the editor sends. Dates are a day ({@code YYYY-MM-DD}) or an ISO instant. */
	public record DiscountInput(String title, String kind, BigDecimal value, String scope, UUID targetId, List<UUID> bookIds,
			String startsAt, String endsAt, boolean active) {
	}

	private static final int MAX_PERCENT = 90;

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final AuditRecorder audit;

	private final Clock clock;

	private final ShopNotices notices;

	public ShopDiscountService(JdbcTemplate jdbc, ShopAccess access, AuditRecorder audit, Clock clock, ShopNotices notices) {
		this.jdbc = jdbc;
		this.access = access;
		this.audit = audit;
		this.clock = clock;
		this.notices = notices;
	}

	@Transactional(readOnly = true)
	public List<Discount> list() {
		access.require(Permissions.SHOP_VIEW);
		List<UUID> ids = jdbc.queryForList("select id from shop_discounts where deleted_at is null order by created_at desc", UUID.class);
		return ids.stream().map(this::load).toList();
	}

	@Transactional
	public Discount create(DiscountInput input) {
		access.require(Permissions.SHOP_MONEY);
		Clean clean = clean(input);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_discounts (id, title, kind, value, scope, target_id, starts_at, ends_at, active, created_by)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, clean.title(), clean.kind(), clean.value(), clean.scope(), clean.targetId(), stamp(clean.startsAt()),
				stamp(clean.endsAt()), clean.active(), ShopSupport.actorId());
		replaceBooks(id, clean.bookIds());
		audit.record("SHOP_DISCOUNT_CREATED", ENTITY, id);
		notices.discount(clean.title(), "CREATED", ShopSupport.actorId());
		return load(id);
	}

	@Transactional
	public Discount update(UUID id, DiscountInput input) {
		access.require(Permissions.SHOP_MONEY);
		lock(id);
		Clean clean = clean(input);
		jdbc.update("""
				update shop_discounts set title = ?, kind = ?, value = ?, scope = ?, target_id = ?, starts_at = ?, ends_at = ?,
				    active = ?, updated_at = now()
				where id = ?
				""", clean.title(), clean.kind(), clean.value(), clean.scope(), clean.targetId(), stamp(clean.startsAt()),
				stamp(clean.endsAt()), clean.active(), id);
		replaceBooks(id, clean.bookIds());
		audit.record("SHOP_DISCOUNT_UPDATED", ENTITY, id);
		notices.discount(clean.title(), "UPDATED", ShopSupport.actorId());
		return load(id);
	}

	/** Soft delete. */
	@Transactional
	public void delete(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		lock(id);
		jdbc.update("update shop_discounts set deleted_at = now(), updated_at = now() where id = ?", id);
		audit.record("SHOP_DISCOUNT_DELETED", ENTITY, id);
	}

	// ---------------------------------------------------------------------------------------------------------------------------

	private record Clean(String title, String kind, BigDecimal value, String scope, UUID targetId, List<UUID> bookIds, Instant startsAt,
			Instant endsAt, boolean active) {
	}

	private Clean clean(DiscountInput input) {
		if (input == null) {
			throw ShopSupport.validation("title", "This is required.");
		}
		String title = ShopSupport.text(input.title(), "title", CatalogSupport.MAX_TITLE, true);
		String kind = choose(input.kind(), "kind", "PERCENT", "FIXED");
		if (input.value() == null) {
			throw ShopSupport.validation("value", "This is required.");
		}
		BigDecimal value = input.value();
		boolean valid = "PERCENT".equals(kind)
				? value.signum() > 0 && value.compareTo(BigDecimal.valueOf(MAX_PERCENT)) <= 0
				: value.signum() > 0 && value.compareTo(BigDecimal.valueOf(CatalogSupport.MAX_PRICE)) <= 0;
		if (!valid) {
			throw ShopErrors.refuse("discountValue");
		}
		String scope = choose(input.scope(), "scope", "ALL", "CATEGORY", "TAG", "WRITER", "BOOKS");
		UUID targetId = target(scope, input.targetId());
		List<UUID> bookIds = "BOOKS".equals(scope) ? books(input.bookIds()) : List.of();
		Instant startsAt = CatalogSupport.start(input.startsAt(), "startsAt");
		Instant endsAt = CatalogSupport.end(input.endsAt(), "endsAt");
		if (startsAt != null && endsAt != null && !startsAt.isBefore(endsAt)) {
			throw ShopErrors.refuse("discountDates");
		}
		return new Clean(title, kind, value, scope, targetId, bookIds, startsAt, endsAt, input.active());
	}

	private static String choose(String value, String field, String... allowed) {
		String chosen = value == null ? "" : value.trim().toUpperCase();
		for (String option : allowed) {
			if (option.equals(chosen)) {
				return chosen;
			}
		}
		throw ShopSupport.validation(field, "Choose one of the options.");
	}

	/** The row a CATEGORY, TAG or WRITER campaign is about. A whole-shop or picked-books campaign has none. */
	private UUID target(String scope, UUID targetId) {
		String table = switch (scope) {
			case "CATEGORY" -> "shop_categories";
			case "TAG" -> "shop_tags";
			case "WRITER" -> "shop_writers";
			default -> null;
		};
		if (table == null) {
			return null;
		}
		if (targetId == null || !live(table, targetId)) {
			throw ShopSupport.validation("targetId", "Choose one from the list.");
		}
		return targetId;
	}

	private List<UUID> books(List<UUID> ids) {
		if (ids == null || ids.isEmpty()) {
			throw ShopSupport.validation("bookIds", "Pick at least one book.");
		}
		List<UUID> books = new ArrayList<>();
		for (UUID id : new LinkedHashSet<>(ids)) {
			if (id == null || !live("shop_books", id)) {
				throw ShopSupport.validation("bookIds", "Choose books from the list.");
			}
			books.add(id);
		}
		return books;
	}

	private boolean live(String table, UUID id) {
		Long found = jdbc.queryForObject("select count(*) from " + table + " where id = ? and deleted_at is null", Long.class, id);
		return found != null && found > 0;
	}

	private void replaceBooks(UUID discountId, List<UUID> bookIds) {
		jdbc.update("delete from shop_discount_books where discount_id = ?", discountId);
		for (UUID bookId : bookIds) {
			jdbc.update("insert into shop_discount_books (discount_id, book_id) values (?, ?)", discountId, bookId);
		}
	}

	private void lock(UUID id) {
		List<UUID> rows = jdbc.queryForList("select id from shop_discounts where id = ? and deleted_at is null for update", UUID.class, id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
	}

	private Discount load(UUID id) {
		Instant now = clock.instant();
		List<Discount> rows = jdbc.query("""
				select id, title, kind, value, scope, target_id, starts_at, ends_at, active
				from shop_discounts where id = ? and deleted_at is null
				""", (rs, i) -> discount(rs, now), id);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private Discount discount(ResultSet rs, Instant now) throws SQLException {
		UUID id = rs.getObject("id", UUID.class);
		String scope = rs.getString("scope");
		UUID targetId = rs.getObject("target_id", UUID.class);
		boolean active = rs.getBoolean("active");
		Instant startsAt = instant(rs.getTimestamp("starts_at"));
		Instant endsAt = instant(rs.getTimestamp("ends_at"));
		List<UUID> bookIds = "BOOKS".equals(scope)
				? jdbc.queryForList("select book_id from shop_discount_books where discount_id = ?", UUID.class, id) : List.of();
		long books = covered(id, scope, targetId, active, startsAt, endsAt, now);
		return new Discount(id, rs.getString("title"), rs.getString("kind"), rs.getBigDecimal("value"), scope, targetId, bookIds,
				startsAt, endsAt, active, books);
	}

	/**
	 * The published books the campaign covers now. A campaign that is off, or outside its dates, covers none. The count leaves out
	 * drafts and hidden books, and deleted ones.
	 */
	private long covered(UUID id, String scope, UUID targetId, boolean active, Instant startsAt, Instant endsAt, Instant now) {
		boolean running = active && (startsAt == null || !startsAt.isAfter(now)) && (endsAt == null || endsAt.isAfter(now));
		if (!running) {
			return 0;
		}
		String base = "select count(*) from shop_books b where b.status = 'PUBLISHED' and b.deleted_at is null";
		Long count = switch (scope) {
			case "CATEGORY" -> jdbc.queryForObject(base + " and b.category_id = ?", Long.class, targetId);
			case "TAG" -> jdbc.queryForObject(base + " and exists (select 1 from shop_book_tags bt where bt.book_id = b.id"
					+ " and bt.tag_id = ?)", Long.class, targetId);
			case "WRITER" -> jdbc.queryForObject(base + " and exists (select 1 from shop_book_writers bw where bw.book_id = b.id"
					+ " and bw.writer_id = ?)", Long.class, targetId);
			case "BOOKS" -> jdbc.queryForObject(base + " and b.id in (select book_id from shop_discount_books where discount_id = ?)",
					Long.class, id);
			default -> jdbc.queryForObject(base, Long.class);
		};
		return count == null ? 0 : count;
	}

	private static Instant instant(Timestamp value) {
		return value == null ? null : value.toInstant();
	}

	private static Timestamp stamp(Instant value) {
		return value == null ? null : Timestamp.from(value);
	}

}
