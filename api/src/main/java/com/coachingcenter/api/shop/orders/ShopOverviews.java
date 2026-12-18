package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;

/**
 * The staff overview. Sales are paid money: online payments by the day they were paid, and cash by the day it was received (the cash is the
 * order total less its paid payments). Offline sales are counted by their sale day, and void sales are left out. Refunds are not taken off;
 * they are on the finance page. Copies sold in the last 30 days count online orders and offline sales alike.
 */
@Service
public class ShopOverviews {

	/** The statuses that count as sold for the top sellers. */
	private static final List<String> SOLD = List.of("PLACED", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED", "READY_FOR_PICKUP",
			"COLLECTED");

	private static final int TOP = 5;

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	private final ShopSettings settings;

	private final Clock clock;

	public ShopOverviews(JdbcTemplate jdbc, ShopAccess access, ShopSettings settings, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.settings = settings;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public ShopOverview overview() {
		access.require(Permissions.SHOP_VIEW);
		LocalDate today = LocalDate.now(clock.withZone(DHAKA));
		ShopOverview.Sales sales = new ShopOverview.Sales(period(today.atStartOfDay(DHAKA).toInstant()),
				period(today.minusDays(6).atStartOfDay(DHAKA).toInstant()), period(today.minusDays(29).atStartOfDay(DHAKA).toInstant()));
		ShopOverview.Sales offline = new ShopOverview.Sales(offlinePeriod(today), offlinePeriod(today.minusDays(6)),
				offlinePeriod(today.minusDays(29)));
		int defaultLow = settings.get().lowStockDefault();
		Instant since = today.minusDays(29).atStartOfDay(DHAKA).toInstant();
		List<ShopOverview.Book> books = books(since, today.minusDays(29));
		List<ShopOverview.Book> low = new ArrayList<>();
		long out = 0;
		for (ShopOverview.Book book : books) {
			if (!"PUBLISHED".equals(book.status())) {
				continue;
			}
			if (ShopStock.OUT_OF_STOCK.equals(book.availability())) {
				out++;
			}
			if (!ShopStock.IN_STOCK.equals(book.availability())) {
				low.add(book);
			}
		}
		low.sort(Comparator.comparing(ShopOverview.Book::availability).thenComparing(ShopOverview.Book::title));
		List<ShopOverview.TopSeller> top = books.stream().filter(book -> book.sold30() > 0)
			.sorted(Comparator.comparingLong(ShopOverview.Book::sold30).reversed().thenComparing(ShopOverview.Book::title)).limit(TOP)
			.map(book -> new ShopOverview.TopSeller(book, book.sold30())).toList();
		return new ShopOverview(sales, offline, needAction(), codDue(), low, out, top, searchMisses(), waiting(defaultLow));
	}

	/** Offline sales that are not void, sold on or after the day: their total and how many there were. */
	private ShopOverview.Period offlinePeriod(LocalDate from) {
		return jdbc.queryForObject("""
				select coalesce(sum(total), 0) as amount, count(*) as orders
				from shop_offline_sales where voided_at is null and sold_on >= :from
				""", new MapSqlParameterSource("from", java.sql.Date.valueOf(from)),
				(rs, i) -> new ShopOverview.Period(rs.getBigDecimal("amount"), rs.getLong("orders")));
	}

	/** The paid money since the instant, and the number of orders it came from. */
	private ShopOverview.Period period(Instant from) {
		return jdbc.queryForObject("""
				select coalesce(sum(s.amount), 0) as amount, count(distinct s.order_id) as orders from (
				    select p.amount, p.order_id from shop_payments p where p.status = 'PAID' and p.paid_at >= :from
				    union all
				    select o.total - coalesce((select sum(p.amount) from shop_payments p where p.order_id = o.id and p.status = 'PAID'), 0),
				        o.id
				    from shop_orders o where o.cash_received_at >= :from
				) s
				""", new MapSqlParameterSource("from", Timestamp.from(from)),
				(rs, i) -> new ShopOverview.Period(rs.getBigDecimal("amount"), rs.getLong("orders")));
	}

	private ShopOverview.NeedAction needAction() {
		return jdbc.queryForObject("""
				select count(*) filter (where status = 'PLACED') as placed,
				    count(*) filter (where status = 'PLACED' and payment_kind = 'COD' and not phone_confirmed) as to_confirm,
				    count(*) filter (where status = 'CONFIRMED' and delivery_kind <> 'PICKUP') as to_pack,
				    count(*) filter (where status = 'PACKED') as to_ship,
				    count(*) filter (where status = 'READY_FOR_PICKUP') as ready
				from shop_orders
				""", new MapSqlParameterSource(), (rs, i) -> new ShopOverview.NeedAction(rs.getLong("placed"), rs.getLong("to_confirm"),
						rs.getLong("to_pack"), rs.getLong("to_ship"), rs.getLong("ready")));
	}

	private BigDecimal codDue() {
		return jdbc.queryForObject("""
				select coalesce(sum(due), 0) from shop_orders
				where status = 'DELIVERED' and payment_kind = 'COD' and cash_received_at is null
				""", new MapSqlParameterSource(), BigDecimal.class);
	}

	/**
	 * Every book that is not deleted, with its availability and the copies sold since the instant: online orders since the instant, and offline
	 * copies (books and the books of sets) sold on or after the day.
	 */
	private List<ShopOverview.Book> books(Instant since, LocalDate sinceDay) {
		int defaultLow = settings.get().lowStockDefault();
		return jdbc.query("""
				select b.id, b.title, b.status, b.stock_qty, b.manual_in_stock, b.low_stock_level, b.cover_stored_name,
				    (select coalesce(sum(i.qty), 0) from shop_order_items i join shop_orders o on o.id = i.order_id
				        where i.book_id = b.id and o.created_at >= :since and o.status in (:sold))
				    + (select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
				        where i.book_id = b.id and s.voided_at is null and s.sold_on >= :sinceDay)
				    + (select coalesce(sum(i.qty), 0) from shop_offline_sale_items i join shop_offline_sales s on s.id = i.sale_id
				        join shop_set_books sb on sb.set_id = i.set_id
				        where sb.book_id = b.id and i.set_id is not null and s.voided_at is null and s.sold_on >= :sinceDay) as sold30
				from shop_books b where b.deleted_at is null
				""", new MapSqlParameterSource("since", Timestamp.from(since)).addValue("sold", SOLD)
				.addValue("sinceDay", java.sql.Date.valueOf(sinceDay)), (rs, i) -> {
					Integer stock = rs.getObject("stock_qty") == null ? null : rs.getInt("stock_qty");
					Integer lowLevel = rs.getObject("low_stock_level") == null ? null : rs.getInt("low_stock_level");
					UUID id = rs.getObject("id", UUID.class);
					String cover = rs.getString("cover_stored_name") != null ? "/api/v1/public/shop/books/" + id + "/cover" : null;
					return new ShopOverview.Book(id, rs.getString("title"), rs.getString("status"), cover, stock,
							rs.getBoolean("manual_in_stock"),
							ShopStock.availability(stock, rs.getBoolean("manual_in_stock"), lowLevel, defaultLow), rs.getLong("sold30"));
				});
	}

	private List<ShopOverview.SearchMiss> searchMisses() {
		return jdbc.query("select query, count, last_at from shop_search_misses order by count desc, last_at desc limit :top",
				new MapSqlParameterSource("top", TOP), (rs, i) -> new ShopOverview.SearchMiss(rs.getString("query"), rs.getLong("count"),
						rs.getTimestamp("last_at").toInstant()));
	}

	/** The books with the most people waiting to be told they are back, with the copies they are waiting for. */
	private List<ShopOverview.Waiting> waiting(int defaultLow) {
		return jdbc.query("""
				select b.id, b.title, count(*) as waiting, b.stock_qty, b.manual_in_stock, b.low_stock_level
				from shop_stock_alerts a join shop_books b on b.id = a.book_id
				where a.notified_at is null and b.deleted_at is null
				group by b.id
				order by waiting desc, b.title limit :top
				""", new MapSqlParameterSource("top", TOP), (rs, i) -> {
					Integer stock = rs.getObject("stock_qty") == null ? null : rs.getInt("stock_qty");
					Integer lowLevel = rs.getObject("low_stock_level") == null ? null : rs.getInt("low_stock_level");
					return new ShopOverview.Waiting(rs.getObject("id", UUID.class), rs.getString("title"), rs.getLong("waiting"),
							ShopStock.availability(stock, rs.getBoolean("manual_in_stock"), lowLevel, defaultLow));
				});
	}

}
