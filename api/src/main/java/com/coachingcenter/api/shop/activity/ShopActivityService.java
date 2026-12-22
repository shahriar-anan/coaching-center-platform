package com.coachingcenter.api.shop.activity;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.activity.ShopActivities.ActivityPage;
import com.coachingcenter.api.shop.activity.ShopActivities.ActivityRow;
import com.coachingcenter.api.shop.activity.ShopActivities.BookFacts;
import com.coachingcenter.api.shop.activity.ShopActivities.StaffName;

/**
 * The library activity page (every bookstore audit row, filtered) and the book facts of the book editor (last change, copies sold). Only
 * the Master and System Admins read the activity; the facts need the bookstore view permission.
 */
@Service
public class ShopActivityService {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final int DEFAULT_SIZE = 50;

	private static final int MAX_SIZE = 100;

	/** The item types of the activity filter, in filter order, with the audit action prefixes each one covers. */
	private static final Map<String, List<String>> TYPES = types();

	/**
	 * The statuses that count as sold. Copied from {@code ShopOverviews.SOLD} (the top sellers), so the book facts count the same orders
	 * as the overview.
	 */
	private static final List<String> SOLD = List.of("PLACED", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED", "READY_FOR_PICKUP",
			"COLLECTED");

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	/** Injects the database and the access checks. */
	public ShopActivityService(JdbcTemplate jdbc, ShopAccess access) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
	}

	private static Map<String, List<String>> types() {
		Map<String, List<String>> types = new LinkedHashMap<>();
		types.put("BOOKS", List.of("SHOP_BOOK_"));
		types.put("STOCK", List.of("SHOP_STOCK_"));
		types.put("SETS", List.of("SHOP_SET_"));
		types.put("ORDERS", List.of("SHOP_ORDER_"));
		types.put("OFFLINE", List.of("SHOP_OFFLINE_SALE_"));
		types.put("PRICES", List.of("SHOP_DISCOUNT_", "SHOP_BOOK_BULK_"));
		types.put("CATALOG", List.of("SHOP_CATEGORY_", "SHOP_TAG_", "SHOP_WRITER_"));
		types.put("STOREFRONT", List.of("SHOP_BANNER_", "SHOP_SECTION_"));
		types.put("REVIEWS", List.of("SHOP_REVIEW_"));
		types.put("SETTINGS", List.of("SHOP_SETTINGS_", "SHOP_COURIER_", "SHOP_COD_BLOCK_"));
		return Collections.unmodifiableMap(types);
	}

	/**
	 * The bookstore audit rows, newest first, filtered by the Dhaka dates (both ends included), the staff member and the item type. Pages are
	 * 50 rows by default, at most 100.
	 */
	@Transactional(readOnly = true)
	public ActivityPage list(LocalDate from, LocalDate to, UUID staff, String type, int page, int size) {
		access.require(Permissions.AUDIT_READ);
		MapSqlParameterSource params = new MapSqlParameterSource();
		List<String> conditions = new ArrayList<>();
		conditions.add("left(a.action, 5) = 'SHOP_'");
		if (from != null) {
			conditions.add("a.created_at >= :fromTs");
			params.addValue("fromTs", Timestamp.from(from.atStartOfDay(DHAKA).toInstant()));
		}
		if (to != null) {
			conditions.add("a.created_at < :toTs");
			params.addValue("toTs", Timestamp.from(to.plusDays(1).atStartOfDay(DHAKA).toInstant()));
		}
		if (staff != null) {
			conditions.add("a.actor_user_id = :staff");
			params.addValue("staff", staff);
		}
		if (type != null && !type.isBlank()) {
			List<String> prefixes = TYPES.get(type);
			if (prefixes == null) {
				throw ShopSupport.validation("type", "Choose a known type.");
			}
			List<String> tests = new ArrayList<>();
			for (int i = 0; i < prefixes.size(); i++) {
				String prefix = prefixes.get(i);
				tests.add("left(a.action, :len" + i + ") = :p" + i);
				params.addValue("len" + i, prefix.length());
				params.addValue("p" + i, prefix);
			}
			conditions.add("(" + String.join(" or ", tests) + ")");
			if ("BOOKS".equals(type)) {
				// SHOP_BOOK_BULK_ belongs to PRICES, so a bulk change is listed under one type only.
				conditions.add("left(a.action, 16) <> 'SHOP_BOOK_BULK_'");
			}
		}
		String where = String.join(" and ", conditions);
		int safePage = Math.max(0, page);
		int safeSize = size <= 0 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
		Long total = jdbc.queryForObject("select count(*) from audit_log a where " + where, params, Long.class);
		params.addValue("size", safeSize);
		params.addValue("offset", (long) safePage * safeSize);
		List<ActivityRow> items = jdbc.query("""
				select a.id, a.created_at, a.actor_user_id, a.action, a.entity_type, a.entity_id,
				  (select ap.full_name from admin_profiles ap where ap.user_id = a.actor_user_id) as actor_name,
				  coalesce(case a.entity_type
				    when 'SHOP_BOOK' then (select b.title from shop_books b where b.id = a.entity_id)
				    when 'SHOP_SET' then (select s.title_en from shop_sets s where s.id = a.entity_id)
				    when 'SHOP_ORDER' then (select o.order_code from shop_orders o where o.id = a.entity_id)
				    when 'SHOP_OFFLINE_SALE' then (select s.sale_code from shop_offline_sales s where s.id = a.entity_id)
				    when 'SHOP_DISCOUNT' then (select d.title from shop_discounts d where d.id = a.entity_id)
				    when 'SHOP_WRITER' then (select w.name_en from shop_writers w where w.id = a.entity_id)
				    when 'SHOP_CATEGORY' then (select c.title_en from shop_categories c where c.id = a.entity_id)
				    when 'SHOP_TAG' then (select t.title_en from shop_tags t where t.id = a.entity_id)
				    when 'SHOP_BANNER' then (select bn.title_en from shop_banners bn where bn.id = a.entity_id)
				    when 'SHOP_SECTION' then (select sc.title_en from shop_sections sc where sc.id = a.entity_id)
				    when 'SHOP_COURIER' then (select cr.name from shop_couriers cr where cr.id = a.entity_id)
				    when 'SHOP_REVIEW' then (select b.title from shop_reviews r join shop_books b on b.id = r.book_id where r.id = a.entity_id)
				    else null end,
				    (select d.code from shop_deleted_records d where d.record_id = a.entity_id order by d.deleted_at desc limit 1)) as entity_label
				from audit_log a
				where\s""" + where + """

				order by a.created_at desc, a.id desc
				limit :size offset :offset
				""", params, (rs, i) -> new ActivityRow(rs.getObject("id", UUID.class), rs.getTimestamp("created_at").toInstant(),
				rs.getObject("actor_user_id", UUID.class), rs.getString("actor_name"), rs.getString("action"),
				rs.getString("entity_type"), rs.getObject("entity_id", UUID.class), rs.getString("entity_label")));
		return new ActivityPage(items, safePage, safeSize, total == null ? 0 : total);
	}

	/** The Master and System Admins who are active, by name, for the staff filter. */
	@Transactional(readOnly = true)
	public List<StaffName> staff() {
		access.require(Permissions.AUDIT_READ);
		return jdbc.query("""
				select u.id, coalesce(ap.full_name, u.email) as name from users u left join admin_profiles ap on ap.user_id = u.id
				where u.role in ('MASTER_ADMIN','SYSTEM_ADMIN') and u.status = 'ACTIVE' and u.deleted_at is null order by name
				""", new MapSqlParameterSource(), (rs, i) -> new StaffName(rs.getObject("id", UUID.class), rs.getString("name")));
	}

	/** The facts of one book for its editor: the last bookstore change, and the copies sold online and offline (all time). */
	@Transactional(readOnly = true)
	public BookFacts bookFacts(UUID bookId) {
		access.require(Permissions.SHOP_VIEW);
		MapSqlParameterSource book = new MapSqlParameterSource("book", bookId).addValue("sold", SOLD);
		Long exists = jdbc.queryForObject("select count(*) from shop_books where id = :book and deleted_at is null", book, Long.class);
		if (exists == null || exists == 0) {
			throw ShopSupport.notFound();
		}
		List<LastChange> last = jdbc.query("""
				select a.created_at, (select ap.full_name from admin_profiles ap where ap.user_id = a.actor_user_id) as name
				from audit_log a where a.entity_id = :book and left(a.action, 5) = 'SHOP_'
				order by a.created_at desc limit 1
				""", book, (rs, i) -> new LastChange(rs.getTimestamp("created_at").toInstant(), rs.getString("name")));
		Instant lastAt = last.isEmpty() ? null : last.get(0).at();
		String lastName = last.isEmpty() ? null : last.get(0).name();
		long soldOnline = count("""
				select coalesce(sum(i.qty), 0) from shop_order_items i join shop_orders o on o.id = i.order_id
				where i.book_id = :book and o.status in (:sold)
				""", book) + count("""
				select coalesce(sum(i.qty), 0) from shop_order_items i join shop_orders o on o.id = i.order_id
				join shop_set_books sb on sb.set_id = i.set_id
				where sb.book_id = :book and i.set_id is not null and o.status in (:sold)
				""", book);
		long soldOffline = count("""
				select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
				where i.book_id = :book and s.voided_at is null
				""", book) + count("""
				select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
				join shop_set_books sb on sb.set_id = i.set_id
				where sb.book_id = :book and i.set_id is not null and s.voided_at is null
				""", book);
		return new BookFacts(lastAt, lastName, soldOnline, soldOffline);
	}

	private long count(String sql, MapSqlParameterSource params) {
		Long value = jdbc.queryForObject(sql, params, Long.class);
		return value == null ? 0 : value;
	}

	/** The newest bookstore change of a book: when, and who made it (null when the staff member has no profile). */
	private record LastChange(Instant at, String name) {
	}

}
