package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopDeletes;
import com.coachingcenter.api.shop.ShopReturns;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopSupport;

import org.springframework.jdbc.core.JdbcTemplate;

/**
 * The staff side of orders (contracts 3.5): the list with its filters and status counts, one order in full, the steps, the bulk pack and
 * ship, the printouts and the CSV. Reads here; every write goes through {@link ShopStaffOrderTx}, one order at a time.
 */
@Service
public class ShopStaffOrders {

	/** Orders on a list page. */
	static final int PAGE_SIZE = 50;

	/** The most orders one bulk step, or one print, takes. */
	static final int MAX_BULK = 200;

	/** The most rows the CSV export takes. */
	static final int MAX_CSV = 5000;

	/** The statuses a list can filter on. */
	static final List<String> STATUSES = List.of("AWAITING_PAYMENT", "PLACED", "CONFIRMED", "PACKED", "SHIPPED", "DELIVERED",
			"READY_FOR_PICKUP", "COLLECTED", "CANCELLED", "RETURNED", "EXPIRED");

	/** Orders that wait for a staff step (the status tab "needs action"). */
	static final List<String> NEEDS_ACTION = List.of("PLACED", "CONFIRMED", "PACKED", "READY_FOR_PICKUP");

	private static final String NEEDS_ACTION_TAB = "NEEDS_ACTION";

	static final String ROW_SELECT = """
			select o.id, o.order_code, o.created_at, o.status, o.recipient_name, o.phone, o.district, o.delivery_kind, o.payment_kind,
			    o.total, case when o.status in ('CANCELLED', 'RETURNED', 'EXPIRED') then 0 else o.due end as due, o.phone_confirmed,
			    (select coalesce(sum(i.qty), 0) from shop_order_items i where i.order_id = o.id) as copies,
			    (exists (select 1 from shop_orders r where r.user_id = o.user_id and r.status = 'RETURNED')
			      or exists (select 1 from shop_cod_blocks cb where cb.deleted_at is null
			        and (cb.user_id = o.user_id or (cb.phone is not null and cb.phone = o.phone)))) as risky
			from shop_orders o
			""";

	/** The filters of the list and the CSV. Every field is optional. */
	public record Filter(String status, String payment, String delivery, UUID courierId, LocalDate from, LocalDate to, String q) {
	}

	private record Where(String sql, MapSqlParameterSource params) {
	}

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	private final ShopStaffOrderTx tx;

	private final ShopOrderViews views;

	private final ShopSettings settings;

	private final ShopOrderPdfs pdfs;

	private final ShopReturns returnStore;

	private final ShopDeletes deletes;

	public ShopStaffOrders(JdbcTemplate jdbc, ShopAccess access, ShopStaffOrderTx tx, ShopOrderViews views, ShopSettings settings,
			ShopOrderPdfs pdfs, ShopReturns returnStore, ShopDeletes deletes) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.tx = tx;
		this.views = views;
		this.settings = settings;
		this.pdfs = pdfs;
		this.returnStore = returnStore;
		this.deletes = deletes;
	}

	@Transactional(readOnly = true)
	public ShopStaffOrderPage list(Filter filter, int page) {
		access.require(Permissions.SHOP_ORDERS);
		int current = Math.max(page, 0);
		Where where = where(filter, true);
		Long total = jdbc.queryForObject("select count(*) from shop_orders o where " + where.sql(), where.params(), Long.class);
		long count = total == null ? 0 : total;
		List<ShopStaffOrderRow> items = jdbc.query(ROW_SELECT + " where " + where.sql()
				+ " order by o.created_at desc, o.id desc limit :limit offset :offset",
				where.params().addValue("limit", PAGE_SIZE).addValue("offset", (long) current * PAGE_SIZE), (rs, i) -> row(rs));
		boolean hasMore = (long) (current + 1) * PAGE_SIZE < count;
		return new ShopStaffOrderPage(items, count, current, hasMore, counts(filter));
	}

	/** One order in full, with its events and the steps allowed now for this caller. */
	@Transactional(readOnly = true)
	public ShopStaffOrder detail(UUID id) {
		access.require(Permissions.SHOP_ORDERS);
		ShopStaffOrderRow row = jdbc.query(ROW_SELECT + " where o.id = :id", new MapSqlParameterSource("id", id), (rs, i) -> row(rs))
			.stream().findFirst().orElseThrow(ShopSupport::notFound);
		Map<String, Object> extra = jdbc.queryForMap("""
				select o.subtotal, o.list_total, o.delivery_fee, o.paid, o.note, o.cancel_reason, o.refund_amount, o.refund_note,
				    o.cash_received_at, o.courier_id, o.tracking_code, o.user_id, o.area, o.address_line
				from shop_orders o where o.id = :id
				""", new MapSqlParameterSource("id", id));
		UUID userId = (UUID) extra.get("user_id");
		BigDecimal paid = (BigDecimal) extra.get("paid");
		BigDecimal refunded = (BigDecimal) extra.get("refund_amount");
		List<ShopOrderLine> lines = views.lines(id);
		List<Returnable> returnable = returnable(row.status(), lines, id);
		boolean copiesLeft = returnable.stream().anyMatch(line -> line.returned() < line.sold());
		BigDecimal paidOnline = jdbc.queryForObject(
				"select coalesce(sum(amount), 0) from shop_payments where order_id = :id and status = 'PAID'",
				new MapSqlParameterSource("id", id), BigDecimal.class);
		List<String> allowed = new ArrayList<>(ShopOrderRules.allowed(row.status(), row.deliveryKind(), row.paymentKind(), row.due(), paid,
				row.total(), refunded, copiesLeft, paidOnline.signum() > 0));
		if (!access.has(Permissions.SHOP_MONEY)) {
			allowed.removeAll(ShopOrderRules.MONEY);
		}
		if (!access.has(Permissions.SHOP_DELETE)) {
			allowed.removeAll(ShopOrderRules.DELETES);
		}
		return new ShopStaffOrder(row.id(), row.orderNo(), row.createdAt(), row.status(), row.buyerName(), row.phone(), row.district(),
				row.deliveryKind(), row.paymentKind(), row.total(), row.due(), row.itemCount(), row.phoneConfirmed(), row.risky(),
				lines, new ShopAddress(row.buyerName(), row.phone(), row.district(), (String) extra.get("area"),
						(String) extra.get("address_line")),
				(String) extra.get("note"), (java.math.BigDecimal) extra.get("subtotal"), (java.math.BigDecimal) extra.get("list_total"),
				(java.math.BigDecimal) extra.get("delivery_fee"), paid,
				views.courier((UUID) extra.get("courier_id"), (String) extra.get("tracking_code")), events(id), allowed,
				instant(extra.get("cash_received_at")), (java.math.BigDecimal) extra.get("refund_amount"),
				(String) extra.get("refund_note"), (String) extra.get("cancel_reason"), buyer(userId, row.buyerName(), row.phone()),
				returnStore.forOrder(id), returnable, paidOnline);
	}

	/** The lines copies can still come back from: only on a shipped, delivered or collected order, each with the copies already back. */
	private List<Returnable> returnable(String status, List<ShopOrderLine> lines, UUID orderId) {
		if (!ShopOrderKinds.SHIPPED.equals(status) && !ShopOrderKinds.DELIVERED.equals(status)
				&& !ShopOrderKinds.COLLECTED.equals(status)) {
			return List.of();
		}
		Map<String, Integer> back = returnStore.returnedByOrderLine(orderId);
		List<Returnable> out = new ArrayList<>();
		for (ShopOrderLine line : lines) {
			String key = line.bookId() != null ? "B:" + line.bookId() : "S:" + line.setId();
			BigDecimal unit = line.qty() > 0 ? line.lineTotal().divide(BigDecimal.valueOf(line.qty()), 2, RoundingMode.HALF_UP)
					: BigDecimal.ZERO;
			out.add(new Returnable(line.bookId(), line.setId(), line.title(), line.qty(), back.getOrDefault(key, 0), unit));
		}
		return out;
	}

	/** A staff step on one order. The money steps need {@code SHOP_MONEY}, held by both admins; the step itself is checked in {@link ShopStaffOrderTx}. */
	public ShopStaffOrder act(UUID id, ShopOrderAction input) {
		access.require(Permissions.SHOP_ORDERS);
		if (input == null || input.kind() == null || !ShopOrderRules.ALL.contains(input.kind())) {
			throw ShopSupport.validation("kind", "Choose a step.");
		}
		if (ShopOrderRules.MONEY.contains(input.kind())) {
			access.require(Permissions.SHOP_MONEY);
		}
		tx.act(id, input, ShopSupport.actorId());
		return detail(id);
	}

	/** Copies back and/or a refund on one online order (contracts 3.6). The rules are checked in {@link ShopStaffOrderTx}. */
	public ShopStaffOrder returnItems(UUID id, ShopReturns.ReturnInput input) {
		access.require(Permissions.SHOP_ORDERS);
		if (input == null) {
			throw ShopSupport.validation("lines", "Choose at least one copy or a refund.");
		}
		tx.returnItems(id, input, ShopSupport.actorId());
		return detail(id);
	}

	/** What a delete of this order would take: the copies still out, and money paid online and not refunded (Master Admin only). */
	@Transactional(readOnly = true)
	public ShopOrderDeletePreview deletePreview(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		ShopStaffOrder order = detail(id);
		BigDecimal refunded = order.refundAmount() == null ? BigDecimal.ZERO : order.refundAmount();
		BigDecimal unrefunded = order.paidOnline().subtract(refunded).max(BigDecimal.ZERO);
		return new ShopOrderDeletePreview(order.orderNo(), deletes.copiesOutForOrder(id),
				unrefunded.signum() > 0 ? unrefunded : null);
	}

	/**
	 * Deletes one online order (Master Admin only; contracts 3.6), in one transaction: the lock, the copies still out (back on the shelf
	 * when asked), the snapshot kept for the records, then the order removed. Student notices about it keep their rows.
	 */
	@Transactional
	public void delete(UUID id, boolean restock) {
		access.require(Permissions.SHOP_DELETE);
		ShopStaffOrderTx.Locked order = tx.lockForDelete(id);
		ShopStaffOrder snapshot = detail(id);
		List<ShopDeletes.CopiesOut> copies = deletes.copiesOutForOrder(id);
		UUID actor = ShopSupport.actorId();
		deletes.stockForDelete(copies, restock, false, id, order.code(), actor);
		deletes.snapshot("ONLINE_ORDER", id, order.code(), order.total(), restock && !copies.isEmpty(), snapshot, actor);
		tx.remove(id);
	}

	/** Marks the online payments of one order as reversed, with a note (Master Admin only; contracts 3.6). */
	public ShopStaffOrder reversePayment(UUID id, ShopReversePayment input) {
		access.require(Permissions.SHOP_DELETE);
		String note = ShopSupport.text(input == null ? null : input.note(), "note", 500, true);
		tx.reversePayment(id, note, ShopSupport.actorId());
		return detail(id);
	}

	/**
	 * Packs or ships many orders. Each order is its own step: an order that cannot take it is listed with its reason, and the rest still go
	 * through.
	 */
	public ShopBulkResult bulk(ShopBulkOrderAction input) {
		access.require(Permissions.SHOP_ORDERS);
		if (input == null || input.ids() == null || input.ids().isEmpty()) {
			throw ShopSupport.validation("ids", "Choose at least one order.");
		}
		if (input.ids().size() > MAX_BULK) {
			throw ShopSupport.validation("ids", "Use at most " + MAX_BULK + " orders at once.");
		}
		if (!"PACK".equals(input.action()) && !"SHIP".equals(input.action())) {
			throw ShopSupport.validation("action", "Choose pack or ship.");
		}
		UUID actor = ShopSupport.actorId();
		int changed = 0;
		List<ShopBulkResult.Refused> refused = new ArrayList<>();
		for (UUID id : input.ids().stream().distinct().toList()) {
			try {
				if ("SHIP".equals(input.action())) {
					tx.bulkShip(id, input.courierId(), actor);
				}
				else {
					tx.act(id, new ShopOrderAction(input.action(), input.courierId(), null, null, null, null, null, null), actor);
				}
				changed++;
			}
			catch (ApiException exception) {
				refused.add(new ShopBulkResult.Refused(id, refusalKey(exception)));
			}
		}
		return new ShopBulkResult(changed, refused);
	}

	@Transactional(readOnly = true)
	public byte[] invoice(UUID id) {
		access.require(Permissions.SHOP_ORDERS);
		return pdfs.invoices(List.of(detail(id)), settings.get());
	}

	@Transactional(readOnly = true)
	public byte[] slip(UUID id) {
		access.require(Permissions.SHOP_ORDERS);
		return pdfs.slips(List.of(detail(id)), weights(List.of(id)));
	}

	/** One printout for several orders: invoices (one page each), or courier slips (four to a page). */
	@Transactional(readOnly = true)
	public byte[] print(List<UUID> ids, String kind) {
		access.require(Permissions.SHOP_ORDERS);
		if (ids == null || ids.isEmpty()) {
			throw ShopSupport.validation("ids", "Choose at least one order.");
		}
		if (ids.size() > MAX_BULK) {
			throw ShopSupport.validation("ids", "Use at most " + MAX_BULK + " orders at once.");
		}
		List<ShopStaffOrder> orders = ids.stream().distinct().map(this::detail).toList();
		if ("INVOICE".equals(kind)) {
			return pdfs.invoices(orders, settings.get());
		}
		if ("SLIP".equals(kind)) {
			return pdfs.slips(orders, weights(orders.stream().map(ShopStaffOrder::id).toList()));
		}
		throw ShopSupport.validation("kind", "Choose invoice or slip.");
	}

	/** The orders that match the filters, as CSV (UTF-8 with a byte order mark, so Excel reads the Bangla names). */
	@Transactional(readOnly = true)
	public byte[] csv(Filter filter) {
		access.require(Permissions.SHOP_ORDERS);
		Where where = where(filter, true);
		List<ShopStaffOrderRow> rows = jdbc.query(ROW_SELECT + " where " + where.sql()
				+ " order by o.created_at desc, o.id desc limit :limit", where.params().addValue("limit", MAX_CSV), (rs, i) -> row(rs));
		StringBuilder csv = new StringBuilder("\uFEFF");
		csv.append("Order,Date,Status,Buyer,Phone,District,Delivery,Payment,Copies,Total,Due,Phone confirmed,Risky\r\n");
		for (ShopStaffOrderRow row : rows) {
			csv.append(String.join(",", cell(row.orderNo()), cell(day(row.createdAt())), cell(row.status()), cell(row.buyerName()),
					cell(row.phone()), cell(row.district()), cell(row.deliveryKind()), cell(row.paymentKind()),
					cell(String.valueOf(row.itemCount())), cell(String.valueOf(row.total())), cell(String.valueOf(row.due())),
					cell(row.phoneConfirmed() ? "yes" : "no"), cell(row.risky() ? "yes" : "no")))
				.append("\r\n");
		}
		return csv.toString().getBytes(StandardCharsets.UTF_8);
	}

	/** The orders with a count for each status, for the tabs. The other filters apply; the status filter does not. */
	private Map<String, Long> counts(Filter filter) {
		Where where = where(filter, false);
		Map<String, Long> counts = new LinkedHashMap<>();
		for (String status : STATUSES) {
			counts.put(status, 0L);
		}
		jdbc.query("select o.status, count(*) from shop_orders o where " + where.sql() + " group by o.status", where.params(),
				rs -> {
					counts.put(rs.getString(1), rs.getLong(2));
				});
		long needs = 0;
		for (String status : NEEDS_ACTION) {
			needs += counts.getOrDefault(status, 0L);
		}
		counts.put(NEEDS_ACTION_TAB, needs);
		return counts;
	}

	private Where where(Filter filter, boolean withStatus) {
		List<String> parts = new ArrayList<>();
		MapSqlParameterSource params = new MapSqlParameterSource();
		parts.add("true");
		if (withStatus && present(filter.status())) {
			if (NEEDS_ACTION_TAB.equals(filter.status())) {
				parts.add("o.status in (:needs)");
				params.addValue("needs", NEEDS_ACTION);
			}
			else {
				if (!STATUSES.contains(filter.status())) {
					throw ShopSupport.validation("status", "Choose a status.");
				}
				parts.add("o.status = :status");
				params.addValue("status", filter.status());
			}
		}
		if (present(filter.payment())) {
			if (!List.of("ONLINE", "COD", "PICKUP").contains(filter.payment())) {
				throw ShopSupport.validation("payment", "Choose a payment kind.");
			}
			parts.add("o.payment_kind = :payment");
			params.addValue("payment", filter.payment());
		}
		if (present(filter.delivery())) {
			if (!List.of("INSIDE", "OUTSIDE", "PICKUP").contains(filter.delivery())) {
				throw ShopSupport.validation("delivery", "Choose a delivery kind.");
			}
			parts.add("o.delivery_kind = :delivery");
			params.addValue("delivery", filter.delivery());
		}
		if (filter.courierId() != null) {
			parts.add("o.courier_id = :courier");
			params.addValue("courier", filter.courierId());
		}
		if (filter.from() != null) {
			parts.add("cast(o.created_at at time zone 'Asia/Dhaka' as date) >= :from");
			params.addValue("from", filter.from());
		}
		if (filter.to() != null) {
			parts.add("cast(o.created_at at time zone 'Asia/Dhaka' as date) <= :to");
			params.addValue("to", filter.to());
		}
		if (present(filter.q())) {
			parts.add("(lower(o.order_code) like :q or lower(o.recipient_name) like :q or o.phone like :q)");
			params.addValue("q", "%" + filter.q().trim().toLowerCase(java.util.Locale.ROOT).replaceAll("[%_\\\\]", "") + "%");
		}
		return new Where(String.join(" and ", parts), params);
	}

	private List<ShopOrderEvent> events(UUID orderId) {
		return jdbc.query("""
				select e.kind, e.status, e.note, e.created_at,
				    coalesce((select a.full_name from admin_profiles a where a.user_id = e.created_by),
				        (select s.full_name from student_profiles s where s.user_id = e.created_by)) as by_name
				from shop_order_events e where e.order_id = :id order by e.created_at, e.id
				""", new MapSqlParameterSource("id", orderId), (rs, i) -> new ShopOrderEvent(rs.getString("kind"),
						rs.getString("status"), rs.getString("note"), rs.getString("by_name"),
						rs.getTimestamp("created_at").toInstant()));
	}

	private ShopStaffBuyer buyer(UUID userId, String fallbackName, String phone) {
		String name = jdbc.queryForObject("""
				select coalesce((select full_name from student_profiles where user_id = :user),
				    (select full_name from admin_profiles where user_id = :user), :fallback)
				""", new MapSqlParameterSource("user", userId).addValue("fallback", fallbackName), String.class);
		return jdbc.queryForObject("""
				select :user as user_id, :name as name,
				    (select count(*) from shop_orders x where x.user_id = :user) as orders,
				    (select count(*) from shop_orders x where x.user_id = :user and x.status in ('DELIVERED', 'COLLECTED')) as delivered,
				    (select count(*) from shop_orders x where x.user_id = :user and x.status = 'RETURNED') as returned,
				    (select count(*) from shop_orders x where x.user_id = :user and x.status = 'CANCELLED') as cancelled,
				    exists (select 1 from shop_cod_blocks cb where cb.deleted_at is null
				        and (cb.user_id = :user or (cb.phone is not null and cb.phone = :phone))) as blocked
				""", new MapSqlParameterSource("user", userId).addValue("name", name).addValue("phone", phone),
				(rs, i) -> new ShopStaffBuyer(userId, name, rs.getLong("orders"), rs.getLong("delivered"), rs.getLong("returned"),
						rs.getLong("cancelled"), rs.getBoolean("blocked")));
	}

	private Map<UUID, Integer> weights(List<UUID> ids) {
		Map<UUID, Integer> found = new LinkedHashMap<>();
		jdbc.query("""
				select i.order_id, coalesce(sum(i.qty * coalesce(b.weight_grams, 0)), 0) as grams
				from shop_order_items i left join shop_books b on b.id = i.book_id
				where i.order_id in (:ids) group by i.order_id
				""", new MapSqlParameterSource("ids", ids), rs -> {
					found.put(rs.getObject(1, UUID.class), rs.getInt(2));
				});
		return found;
	}

	static ShopStaffOrderRow row(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new ShopStaffOrderRow(rs.getObject("id", UUID.class), rs.getString("order_code"),
				rs.getTimestamp("created_at").toInstant(), rs.getString("status"), rs.getString("recipient_name"), rs.getString("phone"),
				rs.getString("district"), rs.getString("delivery_kind"), rs.getString("payment_kind"), rs.getBigDecimal("total"),
				rs.getBigDecimal("due"), rs.getInt("copies"), rs.getBoolean("phone_confirmed"), rs.getBoolean("risky"));
	}

	private static String refusalKey(ApiException exception) {
		String message = exception.getMessage();
		if (exception.code() == ErrorCode.SHOP_REFUSED && message != null && message.startsWith("shopErrors.")) {
			return message.substring("shopErrors.".length());
		}
		return exception.code() == null ? "error" : exception.code().name();
	}

	private static boolean present(String value) {
		return value != null && !value.isBlank();
	}

	private static String day(Instant instant) {
		return ZonedDateTime.ofInstant(instant, java.time.ZoneId.of("Asia/Dhaka")).toLocalDate().toString();
	}

	private static Instant instant(Object value) {
		return value instanceof java.sql.Timestamp timestamp ? timestamp.toInstant() : null;
	}

	/** A CSV cell: quoted when it needs it, and a leading formula sign is neutralised so a spreadsheet does not run it. */
	static String cell(String value) {
		if (value == null) {
			return "";
		}
		String text = value;
		if (!text.isEmpty() && "=+-@".indexOf(text.charAt(0)) >= 0) {
			text = "'" + text;
		}
		if (text.contains(",") || text.contains("\"") || text.contains("\n") || text.contains("\r")) {
			return "\"" + text.replace("\"", "\"\"") + "\"";
		}
		return text;
	}

}
