package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** The buyer's list of orders, the address of the last order, and the paid payments of one order. Only the buyer's own rows are read. */
@Component
public class ShopMyOrderList {

	/** The most orders the list returns, newest first. */
	static final int LIMIT = 200;

	private final NamedParameterJdbcTemplate jdbc;

	public ShopMyOrderList(JdbcTemplate jdbc) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
	}

	@Transactional(readOnly = true)
	public List<ShopMyOrderRow> list(UUID userId) {
		return jdbc.query("""
				select o.id, o.order_code, o.created_at, o.status, o.total, case when o.status in ('CANCELLED', 'RETURNED', 'EXPIRED') then 0 else o.due end as due,
				    (select coalesce(sum(i.qty), 0) from shop_order_items i where i.order_id = o.id) as copies,
				    (select i.book_id from shop_order_items i join shop_books b on b.id = i.book_id
				      where i.order_id = o.id and b.cover_stored_name is not null order by i.title, i.id limit 1) as cover_book
				from shop_orders o where o.user_id = :user order by o.created_at desc, o.id desc limit :limit
				""", new MapSqlParameterSource("user", userId).addValue("limit", LIMIT), (rs, i) -> {
					UUID cover = rs.getObject("cover_book", UUID.class);
					return new ShopMyOrderRow(rs.getObject("id", UUID.class), rs.getString("order_code"),
							rs.getTimestamp("created_at").toInstant(), rs.getString("status"), rs.getBigDecimal("total"),
							rs.getBigDecimal("due"), rs.getInt("copies"),
							cover == null ? null : "/api/v1/public/shop/books/" + cover + "/cover");
				});
	}

	/** The address of the buyer's newest delivery order, to fill the checkout form; empty when there is none. A pickup has no address. */
	@Transactional(readOnly = true)
	public Optional<ShopAddress> lastAddress(UUID userId) {
		return jdbc.query("""
				select recipient_name, phone, district, area, address_line from shop_orders
				where user_id = :user and address_line is not null order by created_at desc, id desc limit 1
				""", new MapSqlParameterSource("user", userId), (rs, i) -> new ShopAddress(rs.getString("recipient_name"),
						rs.getString("phone"), rs.getString("district"), rs.getString("area"), rs.getString("address_line")))
			.stream().findFirst();
	}

	/** The payments of the buyer's order that went through, oldest first. */
	@Transactional(readOnly = true)
	public List<ShopPaidPayment> paidPayments(UUID userId, UUID orderId) {
		return jdbc.query("""
				select p.purpose, p.amount, p.paid_at, p.tran_id from shop_payments p
				join shop_orders o on o.id = p.order_id
				where p.order_id = :id and o.user_id = :user and p.status = 'PAID' order by p.paid_at, p.created_at
				""", new MapSqlParameterSource("id", orderId).addValue("user", userId), (rs, i) -> new ShopPaidPayment(
						rs.getString("purpose"), rs.getBigDecimal("amount"),
						rs.getTimestamp("paid_at") == null ? null : rs.getTimestamp("paid_at").toInstant(), rs.getString("tran_id")));
	}

}
