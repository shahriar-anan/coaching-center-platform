package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopSupport;

/** A buyer's order as the buyer sees it: the full answer ({@link ShopMyOrder}). Other buyers' orders are missing (404). */
@Component
public class ShopOrderViews {

	private final NamedParameterJdbcTemplate jdbc;

	private final Clock clock;

	public ShopOrderViews(JdbcTemplate jdbc, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.clock = clock;
	}

	/** The order row as the view needs it. */
	record Head(UUID id, String orderCode, Instant createdAt, String status, BigDecimal total, BigDecimal due, BigDecimal paid,
			BigDecimal subtotal, BigDecimal listTotal, BigDecimal deliveryFee, String deliveryKind, String paymentKind,
			ShopAddress address, String note, String cancelReason, UUID courierId, String trackingCode, Instant expiresAt) {
	}

	@Transactional(readOnly = true)
	public ShopMyOrder detail(UUID userId, UUID orderId) {
		Instant now = clock.instant();
		Head head = jdbc.query("""
				select id, order_code, created_at, status, total, case when status in ('CANCELLED', 'RETURNED', 'EXPIRED') then 0 else due end as due, paid, subtotal, list_total, delivery_fee, delivery_kind,
				    payment_kind, recipient_name, phone, district, area, address_line, note, cancel_reason, courier_id, tracking_code,
				    expires_at
				from shop_orders where id = :id and user_id = :user
				""", new MapSqlParameterSource("id", orderId).addValue("user", userId), (rs, i) -> new Head(
						rs.getObject("id", UUID.class), rs.getString("order_code"), rs.getTimestamp("created_at").toInstant(),
						rs.getString("status"), rs.getBigDecimal("total"), rs.getBigDecimal("due"), rs.getBigDecimal("paid"),
						rs.getBigDecimal("subtotal"), rs.getBigDecimal("list_total"), rs.getBigDecimal("delivery_fee"),
						rs.getString("delivery_kind"), rs.getString("payment_kind"),
						new ShopAddress(rs.getString("recipient_name"), rs.getString("phone"), rs.getString("district"),
								rs.getString("area"), rs.getString("address_line")),
						rs.getString("note"), rs.getString("cancel_reason"), rs.getObject("courier_id", UUID.class),
						rs.getString("tracking_code"), instant(rs.getTimestamp("expires_at")))).stream().findFirst()
					.orElseThrow(ShopSupport::notFound);
		List<ShopOrderLine> lines = lines(head.id());
		int copies = lines.stream().mapToInt(ShopOrderLine::qty).sum();
		boolean awaiting = "AWAITING_PAYMENT".equals(head.status());
		return new ShopMyOrder(head.id(), head.orderCode(), head.createdAt(), head.status(), head.total(), head.due(), copies,
				lines.isEmpty() ? null : lines.get(0).coverUrl(), lines, head.address(), head.deliveryKind(), head.paymentKind(),
				head.subtotal(), head.listTotal(), head.deliveryFee(), head.paid(), head.note(), courier(head.courierId(), head.trackingCode()),
				timeline(head.id()), awaiting && head.expiresAt() != null && head.expiresAt().isAfter(now),
				awaiting || "PLACED".equals(head.status()), head.paid().signum() > 0, head.cancelReason());
	}

	List<ShopOrderLine> lines(UUID orderId) {
		return jdbc.query("""
				select i.book_id, i.set_id, i.title, i.unit_price, i.list_price, i.qty, i.line_total, b.cover_stored_name
				from shop_order_items i left join shop_books b on b.id = i.book_id
				where i.order_id = :id order by i.title, i.id
				""", new MapSqlParameterSource("id", orderId), (rs, i) -> {
					UUID bookId = rs.getObject("book_id", UUID.class);
					String cover = bookId != null && rs.getString("cover_stored_name") != null
							? "/api/v1/public/shop/books/" + bookId + "/cover"
							: null;
					return new ShopOrderLine(bookId, rs.getObject("set_id", UUID.class), rs.getString("title"), cover,
							rs.getBigDecimal("unit_price"), rs.getBigDecimal("list_price"), rs.getInt("qty"),
							rs.getBigDecimal("line_total"));
				});
	}

	List<ShopTimelineStep> timeline(UUID orderId) {
		return jdbc.query("""
				select status, created_at from shop_order_events
				where order_id = :id and status is not null order by created_at, id
				""", new MapSqlParameterSource("id", orderId),
				(rs, i) -> new ShopTimelineStep(rs.getString("status"), rs.getTimestamp("created_at").toInstant()));
	}

	ShopCourierInfo courier(UUID courierId, String trackingCode) {
		if (courierId == null) {
			return null;
		}
		List<ShopCourierInfo> found = jdbc.query("select name, tracking_url from shop_couriers where id = :id",
				new MapSqlParameterSource("id", courierId), (rs, i) -> new ShopCourierInfo(rs.getString("name"), trackingCode,
						trackingUrl(rs.getString("tracking_url"), trackingCode)));
		return found.isEmpty() ? null : found.get(0);
	}

	/** The courier's link with the code put in where {@code {code}} stands; null without a code. */
	static String trackingUrl(String template, String code) {
		if (template == null || code == null) {
			return null;
		}
		return template.contains("{code}") ? template.replace("{code}", URLEncoder.encode(code, StandardCharsets.UTF_8)) : template;
	}

	private static Instant instant(java.sql.Timestamp value) {
		return value == null ? null : value.toInstant();
	}

}
