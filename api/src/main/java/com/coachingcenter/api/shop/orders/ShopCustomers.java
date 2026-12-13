package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopSupport;

/** The people with at least one order: the list, and one of them in full (contracts 3.5). */
@Service
public class ShopCustomers {

	/** Customers on a list page. */
	static final int PAGE_SIZE = 50;

	/** The newest orders on a customer's detail. */
	static final int RECENT = 10;

	/** One row per buyer with the order totals, joined to the account, the profile name and the COD blocks. */
	private static final String CUSTOMERS = """
			with c as (
			    select o.user_id, count(*) as orders,
			        count(*) filter (where o.status in ('DELIVERED', 'COLLECTED')) as delivered,
			        count(*) filter (where o.status = 'RETURNED') as returned,
			        max(o.created_at) as last_at,
			        sum(o.paid - coalesce(o.refund_amount, 0)) as spent
			    from shop_orders o group by o.user_id
			)
			select c.user_id, coalesce(sp.full_name, ap.full_name, u.email) as name, u.phone, u.email, c.orders, c.spent, c.delivered,
			    c.returned, c.last_at,
			    exists (select 1 from shop_cod_blocks cb where cb.deleted_at is null
			        and (cb.user_id = c.user_id or (cb.phone is not null and cb.phone = u.phone))) as blocked
			from c
			join users u on u.id = c.user_id
			left join student_profiles sp on sp.user_id = u.id
			left join admin_profiles ap on ap.user_id = u.id
			""";

	private static final String COUNT = """
			select count(*) from users u
			join (select distinct o.user_id from shop_orders o) c on c.user_id = u.id
			left join student_profiles sp on sp.user_id = u.id
			left join admin_profiles ap on ap.user_id = u.id
			""";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	public ShopCustomers(JdbcTemplate jdbc, ShopAccess access) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
	}

	@Transactional(readOnly = true)
	public ShopCustomerPage list(String q, int page) {
		access.require(Permissions.SHOP_ORDERS);
		int current = Math.max(page, 0);
		MapSqlParameterSource params = new MapSqlParameterSource();
		String where = where(q, params);
		Long total = jdbc.queryForObject(COUNT + where, params, Long.class);
		long count = total == null ? 0 : total;
		List<ShopCustomerRow> items = jdbc.query(CUSTOMERS + where + " order by c.last_at desc, c.user_id limit :limit offset :offset",
				params.addValue("limit", PAGE_SIZE).addValue("offset", (long) current * PAGE_SIZE), (rs, i) -> row(rs));
		return new ShopCustomerPage(items, count, current, (long) (current + 1) * PAGE_SIZE < count);
	}

	@Transactional(readOnly = true)
	public ShopCustomerDetail detail(UUID userId) {
		access.require(Permissions.SHOP_ORDERS);
		MapSqlParameterSource params = new MapSqlParameterSource("user", userId);
		ShopCustomerRow row = jdbc.query(CUSTOMERS + " where c.user_id = :user", params, (rs, i) -> row(rs)).stream().findFirst()
			.orElseThrow(ShopSupport::notFound);
		String email = jdbc.queryForObject("select email from users where id = :user", params, String.class);
		List<ShopStaffOrderRow> recent = jdbc.query(ShopStaffOrders.ROW_SELECT + " where o.user_id = :user order by o.created_at desc, o.id desc limit :limit",
				params.addValue("limit", RECENT), (rs, i) -> ShopStaffOrders.row(rs));
		return new ShopCustomerDetail(row.userId(), row.name(), row.phone(), row.orders(), row.spent(), row.delivered(), row.returned(),
				row.lastOrderAt(), row.codBlocked(), email, recent);
	}

	/** The search matches the name, the phone or the email. */
	private static String where(String q, MapSqlParameterSource params) {
		if (q == null || q.isBlank()) {
			return "";
		}
		params.addValue("q", "%" + q.trim().toLowerCase(Locale.ROOT).replaceAll("[%_\\\\]", "") + "%");
		return " where lower(coalesce(sp.full_name, ap.full_name, '')) like :q or u.phone like :q or lower(u.email) like :q";
	}

	private static ShopCustomerRow row(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new ShopCustomerRow(rs.getObject("user_id", UUID.class), rs.getString("name"), rs.getString("phone"), rs.getLong("orders"),
				rs.getBigDecimal("spent"), rs.getLong("delivered"), rs.getLong("returned"),
				rs.getTimestamp("last_at").toInstant(), rs.getBoolean("blocked"));
	}

}
