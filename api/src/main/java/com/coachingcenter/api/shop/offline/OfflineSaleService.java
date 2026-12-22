package com.coachingcenter.api.shop.offline;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.PhoneNumbers;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopDeletes;
import com.coachingcenter.api.shop.ShopDeletes.CopiesOut;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopReturns;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.offline.OfflineSales.CashRow;
import com.coachingcenter.api.shop.offline.OfflineSales.DeletePreview;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineCourier;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineCourierInput;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineDiscountInput;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineLine;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineLineInput;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflinePrice;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSale;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSaleInput;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSalePage;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSaleRow;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineTotals;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineVoidInput;
import com.coachingcenter.api.shop.offline.OfflineSales.StaffName;
import com.coachingcenter.api.shop.orders.ShopOfflineReceiptPdf;
import com.coachingcenter.api.shop.orders.ShopOrderLine;

/**
 * Offline book sales: a sale made at the physical shop. A sale takes its copies from the same stock the website uses, and a void gives
 * them back. Nothing is deleted: a void keeps the sale with its reason. Every method needs {@code SHOP_ORDERS}.
 */
@Service
public class OfflineSaleService {

	/** The payment methods a sale may use. */
	static final List<String> METHODS = List.of("CASH", "BKASH", "NAGAD", "CARD", "OTHER");

	/** The kinds of a whole-sale discount: a percent, a taka amount, or the new total. */
	static final List<String> DISCOUNT_KINDS = List.of("PERCENT", "AMOUNT", "TOTAL");

	/** The most lines one sale may have. */
	static final int MAX_LINES = 50;

	/** The most copies one line may take. */
	static final int MAX_QTY = 999;

	/** The highest unit price a line may have. */
	static final BigDecimal MAX_PRICE = new BigDecimal("999999.99");

	/** The largest sale total the database column holds (NUMERIC(12,2)). */
	static final BigDecimal MAX_TOTAL = new BigDecimal("9999999999.99");

	/** Rows on a list page, when the caller gives no size. */
	static final int PAGE = 50;

	/** The most rows one list page may show. */
	static final int MAX_PAGE = 100;

	/** The most sales the CSV export takes. */
	static final int MAX_CSV = 5000;

	/** How many days back a sale may be dated. */
	static final int MAX_DAYS_BACK = 365;

	/** The most days a cash summary may cover, both ends included. */
	static final int MAX_SUMMARY_DAYS = 92;

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	/** Copies sold on a sale, and copies returned on it (restocked or written off), as subqueries on the sale row s. */
	private static final String SOLD_SQL = "(select coalesce(sum(i.qty), 0) from shop_offline_sale_items i where i.sale_id = s.id)";

	private static final String RETURNED_SQL = "(select coalesce(sum(ri.qty), 0) from shop_return_items ri"
			+ " join shop_returns r on r.id = ri.return_id where r.offline_sale_id = s.id)";

	/** Refunds recorded through returns on a sale. */
	private static final String REFUNDED_SQL = "(select coalesce(sum(r.refund_amount), 0) from shop_returns r where r.offline_sale_id = s.id)";

	private static final String ROW_SQL = """
			select s.id, s.sale_code, s.sold_on, s.buyer_name, s.payment_method, s.total, s.item_count, s.voided_at,
			    (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as created_by_name,
			    """ + SOLD_SQL + " as sold_copies, " + RETURNED_SQL + """
			 as returned_copies
			from shop_offline_sales s
			""";

	private static final String HEADER_SQL = """
			select s.*,
			    (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as created_by_name,
			    (select ap.full_name from admin_profiles ap where ap.user_id = s.voided_by) as voided_by_name,
			    (select cr.name from shop_couriers cr where cr.id = s.courier_id) as courier_name
			from shop_offline_sales s where s.id = ?
			""";

	private static final String CSV_SQL = """
			select s.sale_code, s.sold_on, s.buyer_name, s.buyer_phone, s.payment_method, s.item_count, s.total, s.voided_at,
			    s.void_reason, (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as staff_name,
			    coalesce(s.subtotal, s.total) as subtotal, s.sale_discount, """ + REFUNDED_SQL + " as refunded, " + SOLD_SQL
			+ " as sold_copies, " + RETURNED_SQL + """
			 as returned_copies
			from shop_offline_sales s
			""";

	private static final String SET_BOOKS_SQL = """
			select sb.book_id from shop_set_books sb join shop_books b on b.id = sb.book_id and b.deleted_at is null where sb.set_id = ?
			""";

	private final JdbcTemplate jdbc;

	private final NamedParameterJdbcTemplate named;

	private final ShopAccess access;

	private final ShopStock stock;

	private final ShopPricing pricing;

	private final AuditRecorder audit;

	private final ShopOfflineReceiptPdf receipts;

	private final Clock clock;

	private final ShopNotices notices;

	private final ShopReturns shopReturns;

	private final ShopDeletes shopDeletes;

	/** The filters of the sales list and its CSV. Dates are inclusive; {@code status} is ALL, ACTIVE or VOID. */
	public record Filter(LocalDate from, LocalDate to, String method, UUID staff, String q, String status) {
	}

	/**
	 * Injects the database, the permission check, the stock, the prices, the audit log, the receipt, the clock, the notices, the returns
	 * and the delete helpers.
	 */
	public OfflineSaleService(JdbcTemplate jdbc, ShopAccess access, ShopStock stock, ShopPricing pricing, AuditRecorder audit,
			ShopOfflineReceiptPdf receipts, Clock clock, ShopNotices notices, ShopReturns shopReturns, ShopDeletes shopDeletes) {
		this.jdbc = jdbc;
		this.named = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.stock = stock;
		this.pricing = pricing;
		this.audit = audit;
		this.receipts = receipts;
		this.clock = clock;
		this.notices = notices;
		this.shopReturns = shopReturns;
		this.shopDeletes = shopDeletes;
	}

	/**
	 * Records a sale. The lines are checked, the copies are locked and checked against the stock, and then the sale and its stock moves
	 * are saved together. A short counted book refuses the whole sale.
	 */
	@Transactional
	public OfflineSale create(OfflineSaleInput input) {
		access.require(Permissions.SHOP_ORDERS);
		if (input == null) {
			throw ShopSupport.validation("lines", "Add at least one book.");
		}
		LocalDate soldOn = parseSoldOn(input.soldOn());
		String method = parseMethod(input.paymentMethod());
		String buyerName = ShopSupport.text(input.buyerName(), "buyerName", 120, false);
		String buyerPhone = ShopSupport.text(input.buyerPhone(), "buyerPhone", 32, false);
		String note = ShopSupport.text(input.note(), "note", 500, false);
		List<OfflineLineInput> lines = input.lines();
		if (lines == null || lines.isEmpty()) {
			throw ShopErrors.refuse("offlineNoLines");
		}
		checkLines(lines);
		List<Item> items = loadItems(lines);
		Map<UUID, Integer> need = copies(items);
		lockStock(need);

		BigDecimal subtotal = BigDecimal.ZERO;
		BigDecimal listTotal = BigDecimal.ZERO;
		int itemCount = 0;
		for (Item item : items) {
			subtotal = subtotal.add(lineTotal(item));
			listTotal = listTotal.add(item.listPrice().multiply(BigDecimal.valueOf(item.qty())));
			itemCount += item.qty();
		}
		subtotal = subtotal.setScale(2, RoundingMode.HALF_UP);
		listTotal = listTotal.setScale(2, RoundingMode.HALF_UP);
		if (subtotal.compareTo(MAX_TOTAL) > 0 || listTotal.compareTo(MAX_TOTAL) > 0) {
			throw ShopSupport.validation("lines", "This sale is too large. Split it into two sales.");
		}
		Discount discount = discount(input.saleDiscount(), subtotal);
		BigDecimal total = subtotal.subtract(discount.amount());
		CourierRow courier = courier(input.courier(), total);

		Long saleNo = jdbc.queryForObject("select nextval('shop_offline_sale_no_seq')", Long.class);
		String saleCode = "OFS-" + String.format("%06d", saleNo);
		UUID id = UUID.randomUUID();
		UUID actor = ShopSupport.actorId();
		jdbc.update("""
				insert into shop_offline_sales (id, sale_no, sale_code, sold_on, buyer_name, buyer_phone, payment_method, note, list_total,
				    total, item_count, created_by, created_at, subtotal, sale_discount, sale_discount_percent, ship_by_courier, ship_name,
				    ship_phone, ship_district, ship_area, ship_address, courier_id, collect_amount)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, saleNo, saleCode, soldOn, buyerName, buyerPhone, method, note, listTotal, total, itemCount, actor,
				Timestamp.from(clock.instant()), subtotal, discount.amount(), discount.percent(), courier != null,
				courier == null ? null : courier.name(), courier == null ? null : courier.phone(),
				courier == null ? null : courier.district(), courier == null ? null : courier.area(),
				courier == null ? null : courier.addressLine(), courier == null ? null : courier.courierId(),
				courier == null ? null : courier.collectAmount());
		for (int position = 0; position < items.size(); position++) {
			Item item = items.get(position);
			jdbc.update("""
					insert into shop_offline_sale_items (id, sale_id, book_id, set_id, title, qty, unit_price, list_price, line_total, position)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
					""", UUID.randomUUID(), id, item.bookId(), item.setId(), item.title(), item.qty(), item.unitPrice(), item.listPrice(),
					lineTotal(item), position);
		}
		for (Map.Entry<UUID, Integer> entry : need.entrySet()) {
			stock.move(entry.getKey(), -entry.getValue(), "OFFLINE_SALE", null, id, saleCode, actor);
		}
		audit.record("SHOP_OFFLINE_SALE_CREATED", "SHOP_OFFLINE_SALE", id);
		return detail(id);
	}

	/** One sale with its lines. A missing sale is a 404. */
	@Transactional(readOnly = true)
	public OfflineSale detail(UUID id) {
		access.require(Permissions.SHOP_ORDERS);
		Map<UUID, Integer> returned = shopReturns.returnedByOfflineItem(id);
		List<OfflineLine> lines = jdbc.query("select * from shop_offline_sale_items where sale_id = ? order by position",
				(rs, i) -> line(rs, returned.getOrDefault(rs.getObject("id", UUID.class), 0)), id);
		Integer weight = weightGrams(id);
		List<ShopReturns.View> returns = shopReturns.forSale(id);
		BigDecimal refunded = shopReturns.refundedForSale(id);
		List<OfflineSale> found = jdbc.query(HEADER_SQL, (rs, i) -> sale(rs, lines, weight, returns, refunded), id);
		if (found.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return found.get(0);
	}

	/**
	 * Voids a sale with a reason. The copies it took go back to the stock, and the sale stays in the list marked as void. A second void is
	 * refused.
	 */
	@Transactional
	public OfflineSale voidSale(UUID id, OfflineVoidInput input) {
		access.require(Permissions.SHOP_ORDERS);
		String reason = ShopSupport.text(input == null ? null : input.reason(), "reason", 500, true);
		List<SaleHead> heads = jdbc.query("select sale_code, voided_at from shop_offline_sales where id = ? for update",
				(rs, i) -> new SaleHead(rs.getString("sale_code"), instant(rs, "voided_at")), id);
		if (heads.isEmpty()) {
			throw ShopSupport.notFound();
		}
		SaleHead head = heads.get(0);
		if (head.voidedAt() != null) {
			throw ShopErrors.refuse("offlineAlreadyVoid");
		}
		UUID actor = ShopSupport.actorId();
		// Only the copies still out: a copy returned earlier is already back (or written off) and must not go back twice.
		for (CopiesOut copy : shopDeletes.copiesOutForSale(id)) {
			stock.move(copy.bookId(), copy.qty(), "OFFLINE_VOID", null, id, head.saleCode(), actor);
		}
		jdbc.update("update shop_offline_sales set voided_at = ?, voided_by = ?, void_reason = ? where id = ?",
				Timestamp.from(clock.instant()), actor, reason, id);
		audit.record("SHOP_OFFLINE_SALE_VOIDED", "SHOP_OFFLINE_SALE", id);
		notices.offlineSaleVoided(id, actor);
		return detail(id);
	}

	/**
	 * Takes copies back and/or records a refund on a sale. Each returned line is checked against the copies still out; a copy taken back
	 * is restocked, or written off (it goes back and then leaves as damaged, so the count does not change). Not on a cancelled sale.
	 */
	@Transactional
	public OfflineSale returnItems(UUID id, ShopReturns.ReturnInput input) {
		access.require(Permissions.SHOP_ORDERS);
		List<SaleTotals> heads = jdbc.query("select sale_code, voided_at, total from shop_offline_sales where id = ? for update",
				(rs, i) -> new SaleTotals(rs.getString("sale_code"), rs.getTimestamp("voided_at") != null, rs.getBigDecimal("total")), id);
		if (heads.isEmpty()) {
			throw ShopSupport.notFound();
		}
		SaleTotals head = heads.get(0);
		if (head.voided()) {
			throw ShopErrors.refuse("returnCancelled");
		}
		ShopReturns.ReturnInput in = input == null ? new ShopReturns.ReturnInput(null, null, null, null, null, null) : input;
		List<ShopReturns.ReturnLineInput> asked = in.lines() == null ? List.of() : in.lines();
		Map<UUID, OfflineLine> items = new HashMap<>();
		for (OfflineLine line : jdbc.query("select * from shop_offline_sale_items where sale_id = ?", (rs, i) -> line(rs, 0), id)) {
			items.put(line.id(), line);
		}
		Map<UUID, Integer> back = shopReturns.returnedByOfflineItem(id);
		Map<UUID, Integer> taking = new HashMap<>();
		List<ShopReturns.Line> lines = new ArrayList<>();
		int copies = 0;
		for (int i = 0; i < asked.size(); i++) {
			ShopReturns.ReturnLineInput ask = asked.get(i);
			String at = "lines[" + i + "]";
			if (ask == null) {
				throw ShopSupport.validation(at, "Pick a line of this sale.");
			}
			if (ask.qty() < 0) {
				throw ShopSupport.validation(at + ".qty", "Use zero or more copies.");
			}
			if (ask.qty() == 0) {
				continue;
			}
			OfflineLine item = ask.lineId() == null ? null : items.get(ask.lineId());
			if (item == null) {
				throw ShopSupport.validation(at + ".lineId", "Pick a line of this sale.");
			}
			int taken = taking.merge(item.id(), ask.qty(), Integer::sum);
			if (taken > item.qty() - back.getOrDefault(item.id(), 0)) {
				throw ShopErrors.refuse("returnTooMany");
			}
			lines.add(new ShopReturns.Line(item.bookId(), item.setId(), item.id(), item.title(), ask.qty(), ask.restock()));
			copies += ask.qty();
		}
		BigDecimal refund = in.refundAmount() == null ? BigDecimal.ZERO : in.refundAmount();
		if (copies == 0 && refund.signum() == 0) {
			throw ShopErrors.refuse("returnNothing");
		}
		if (refund.compareTo(head.total().subtract(shopReturns.refundedForSale(id))) > 0) {
			throw ShopErrors.refuse("refundTooHigh");
		}
		LocalDate refundedOn = refundDate(in.refundedOn());
		String note = shopReturns.checkHead(in.reason(), in.note(), in.refundAmount(), in.refundMethod(), refundedOn);
		String method = refund.signum() > 0 ? in.refundMethod() : null;

		UUID actor = ShopSupport.actorId();
		for (ShopReturns.Line line : lines) {
			List<UUID> books = line.bookId() != null ? List.of(line.bookId())
					: jdbc.queryForList(SET_BOOKS_SQL, UUID.class, line.setId());
			for (UUID bookId : books) {
				if (line.bookId() != null && !activeBook(bookId)) {
					continue;
				}
				giveBack(bookId, line.qty(), line.restock(), id, head.saleCode(), actor);
			}
		}
		shopReturns.insert(id, null, in.reason(), note, refund, method, refundedOn, lines, actor);
		audit.record("SHOP_OFFLINE_SALE_RETURNED", "SHOP_OFFLINE_SALE", id);
		return detail(id);
	}

	/**
	 * One copy batch taken back: the link to the sale shows the copies coming back. A restocked batch is done there; a written-off batch
	 * then leaves as damaged with no link, so the copies no longer count as still out with the sale.
	 */
	private void giveBack(UUID bookId, int qty, boolean restock, UUID saleId, String code, UUID actor) {
		stock.move(bookId, qty, "OFFLINE_RETURN", null, saleId, code + " returned", actor);
		if (!restock) {
			stock.move(bookId, -qty, "DAMAGED", null, null, code + " returned damaged", actor);
		}
	}

	/** True when the book is still in the catalogue. A deleted book cannot take stock moves. */
	private boolean activeBook(UUID bookId) {
		Integer count = jdbc.queryForObject("select count(*) from shop_books where id = ? and deleted_at is null", Integer.class, bookId);
		return count != null && count > 0;
	}

	/** The refund date: the one given (2026-12-19), or today in Dhaka when none is given. */
	private LocalDate refundDate(String value) {
		if (value == null || value.isBlank()) {
			return LocalDate.now(clock.withZone(DHAKA));
		}
		try {
			return LocalDate.parse(value.trim());
		}
		catch (DateTimeParseException invalid) {
			throw ShopSupport.validation("refundedOn", "Use a date like 2026-12-19.");
		}
	}

	/** What a delete of the sale would remove: its code and the copies still out. Master Admin only. */
	@Transactional(readOnly = true)
	public DeletePreview deletePreview(UUID id) {
		access.require(Permissions.SHOP_DELETE);
		List<String> codes = jdbc.query("select sale_code from shop_offline_sales where id = ?", (rs, i) -> rs.getString(1), id);
		if (codes.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return new DeletePreview(codes.get(0), shopDeletes.copiesOutForSale(id), null);
	}

	/**
	 * Deletes a sale. The copies still out go back to the stock when {@code restock} is true; either way the history shows the delete. The
	 * sale, its lines and its returns are removed, and a snapshot of it is kept for the Master Admin. Master Admin only.
	 */
	@Transactional
	public void delete(UUID id, boolean restock) {
		access.require(Permissions.SHOP_DELETE);
		List<SaleTotals> heads = jdbc.query("select sale_code, voided_at, total from shop_offline_sales where id = ? for update",
				(rs, i) -> new SaleTotals(rs.getString("sale_code"), rs.getTimestamp("voided_at") != null, rs.getBigDecimal("total")), id);
		if (heads.isEmpty()) {
			throw ShopSupport.notFound();
		}
		SaleTotals head = heads.get(0);
		OfflineSale sale = detail(id);
		UUID actor = ShopSupport.actorId();
		List<CopiesOut> copies = shopDeletes.copiesOutForSale(id);
		shopDeletes.stockForDelete(copies, restock, true, id, head.saleCode(), actor);
		shopDeletes.snapshot("OFFLINE_SALE", id, head.saleCode(), head.total(), restock && !copies.isEmpty(), sale, actor);
		jdbc.update("delete from shop_offline_sales where id = ?", id);
		audit.record("SHOP_OFFLINE_SALE_DELETED", "SHOP_OFFLINE_SALE", id);
	}

	/** One page of the sales list, newest sale date first, with the totals of the sales that are not void. */
	@Transactional(readOnly = true)
	public OfflineSalePage list(Filter filter, int page, int size) {
		access.require(Permissions.SHOP_ORDERS);
		Conditions conditions = conditions(filter);
		int current = Math.max(page, 0);
		int limit = size < 1 ? PAGE : Math.min(size, MAX_PAGE);
		MapSqlParameterSource params = new MapSqlParameterSource(conditions.params().getValues())
			.addValue("size", limit)
			.addValue("offset", (long) current * limit);
		List<OfflineSaleRow> items = named.query(ROW_SQL + " where " + conditions.sql()
				+ " order by s.sold_on desc, s.created_at desc limit :size offset :offset", params, (rs, i) -> row(rs));
		Long total = named.queryForObject("select count(*) from shop_offline_sales s where " + conditions.sql(), conditions.params(),
				Long.class);

		Conditions active = conditions.and("s.voided_at is null");
		Long count = named.queryForObject("select count(*) from shop_offline_sales s where " + active.sql(), active.params(), Long.class);
		BigDecimal amount = named.queryForObject("select coalesce(sum(s.total), 0) from shop_offline_sales s where " + active.sql(),
				active.params(), BigDecimal.class);
		Map<String, BigDecimal> byMethod = new LinkedHashMap<>();
		for (String method : METHODS) {
			byMethod.put(method, BigDecimal.ZERO);
		}
		named.query("select s.payment_method, coalesce(sum(s.total), 0) as amount from shop_offline_sales s where " + active.sql()
				+ " group by s.payment_method", active.params(), rs -> {
					byMethod.put(rs.getString("payment_method"), rs.getBigDecimal("amount"));
				});
		OfflineTotals totals = new OfflineTotals(count == null ? 0 : count, amount, byMethod);
		return new OfflineSalePage(items, current, limit, total == null ? 0 : total, totals);
	}

	/** The sales that match the filter, as CSV (UTF-8 with a byte order mark, so Excel reads the Bangla names). */
	@Transactional(readOnly = true)
	public byte[] csv(Filter filter) {
		access.require(Permissions.SHOP_ORDERS);
		Conditions conditions = conditions(filter);
		MapSqlParameterSource params = new MapSqlParameterSource(conditions.params().getValues()).addValue("limit", MAX_CSV);
		List<String> rows = named.query(CSV_SQL + " where " + conditions.sql()
				+ " order by s.sold_on desc, s.created_at desc limit :limit", params, (rs, i) -> csvLine(rs));
		StringBuilder csv = new StringBuilder("﻿");
		csv.append("Sale,Date,Buyer,Phone,Method,Copies,Total,Subtotal,Sale discount,Refunded,Status,Staff,Void,Void reason\r\n");
		for (String row : rows) {
			csv.append(row).append("\r\n");
		}
		return csv.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
	}

	/** The cash taken per day, staff member and payment method, for a range of at most 92 days. Void sales are left out. */
	@Transactional(readOnly = true)
	public List<CashRow> cashSummary(LocalDate from, LocalDate to) {
		access.require(Permissions.SHOP_ORDERS);
		if (from == null) {
			throw ShopSupport.validation("from", "Choose a start date.");
		}
		if (to == null) {
			throw ShopSupport.validation("to", "Choose an end date.");
		}
		if (to.isBefore(from)) {
			throw ShopSupport.validation("to", "Use an end date on or after the start.");
		}
		if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_SUMMARY_DAYS) {
			throw ShopSupport.validation("to", "Use a range of at most 92 days.");
		}
		return jdbc.query("""
				select s.sold_on, s.created_by, (select ap.full_name from admin_profiles ap where ap.user_id = s.created_by) as staff_name,
				  s.payment_method, count(*) as count, coalesce(sum(s.total), 0) as amount
				from shop_offline_sales s
				where s.voided_at is null and s.sold_on between ? and ?
				group by s.sold_on, s.created_by, s.payment_method
				order by s.sold_on desc, staff_name, s.payment_method
				""", (rs, i) -> new CashRow(rs.getObject("sold_on", LocalDate.class), rs.getObject("created_by", UUID.class),
						rs.getString("staff_name"), rs.getString("payment_method"), rs.getLong("count"), rs.getBigDecimal("amount")),
				from, to);
	}

	/** The price a book or a set is sold at now, and its stock count. Exactly one of the two ids is needed. */
	@Transactional(readOnly = true)
	public OfflinePrice price(UUID bookId, UUID setId) {
		access.require(Permissions.SHOP_ORDERS);
		if ((bookId == null) == (setId == null)) {
			throw ShopSupport.validation("bookId", "Pick a book or a set.");
		}
		if (bookId != null) {
			List<Stock> rows = jdbc.query("select title, stock_qty from shop_books where id = ? and deleted_at is null",
					(rs, i) -> new Stock(rs.getString("title"), (Integer) rs.getObject("stock_qty")), bookId);
			if (rows.isEmpty()) {
				throw ShopSupport.notFound();
			}
			Stock row = rows.get(0);
			return new OfflinePrice(bookId, null, row.title(), listPrice(bookId), row.stockQty(), row.stockQty() != null);
		}
		SetRow set = setRow(setId);
		Integer stockQty = jdbc.queryForObject("""
				select min(b.stock_qty) from shop_set_books sb
				join shop_books b on b.id = sb.book_id
				where sb.set_id = ? and b.deleted_at is null and b.stock_qty is not null
				""", Integer.class, setId);
		return new OfflinePrice(null, setId, set.title(), set.price().setScale(2, RoundingMode.HALF_UP), stockQty, stockQty != null);
	}

	/** The active Master and System Admins, for the staff filter. */
	@Transactional(readOnly = true)
	public List<StaffName> staff() {
		access.require(Permissions.SHOP_ORDERS);
		return jdbc.query("""
				select u.id, coalesce(ap.full_name, u.email) as name from users u left join admin_profiles ap on ap.user_id = u.id
				where u.role in ('MASTER_ADMIN', 'SYSTEM_ADMIN') and u.status = 'ACTIVE' and u.deleted_at is null order by name
				""", (rs, i) -> new StaffName(rs.getObject("id", UUID.class), rs.getString("name")));
	}

	/** The receipt of a sale as a PDF. A voided sale prints VOID. */
	@Transactional(readOnly = true)
	public byte[] receipt(UUID id) {
		access.require(Permissions.SHOP_ORDERS);
		OfflineSale sale = detail(id);
		List<ShopOrderLine> lines = sale.lines().stream()
			.map(line -> new ShopOrderLine(line.bookId(), line.setId(), line.title(), null, line.unitPrice(), line.listPrice(), line.qty(),
					line.lineTotal()))
			.toList();
		return receipts.render(sale.saleCode(), sale.soldOn(), sale.buyerName(), sale.buyerPhone(), sale.paymentMethod(), lines,
				sale.listTotal(), sale.subtotal(), sale.saleDiscount(), sale.saleDiscountPercent(), sale.total(), sale.returns(),
				sale.voidedAt() != null);
	}

	/** The sale date: required, a date like 2026-12-19, not after today in Dhaka and not more than 365 days back. */
	private LocalDate parseSoldOn(String value) {
		String text = ShopSupport.text(value, "soldOn", 10, true);
		LocalDate soldOn;
		try {
			soldOn = LocalDate.parse(text);
		}
		catch (DateTimeParseException invalid) {
			throw ShopSupport.validation("soldOn", "Use a date like 2026-12-19.");
		}
		LocalDate today = LocalDate.now(clock.withZone(DHAKA));
		if (soldOn.isAfter(today) || soldOn.isBefore(today.minusDays(MAX_DAYS_BACK))) {
			throw ShopErrors.refuse("offlineDateRange");
		}
		return soldOn;
	}

	/** The payment method, trimmed and upper-cased, when it is one of the five. */
	private static String parseMethod(String value) {
		String method = upper(value);
		if (method == null || !METHODS.contains(method)) {
			throw ShopSupport.validation("paymentMethod", "Choose cash, bKash, Nagad, card or other.");
		}
		return method;
	}

	/** The field checks of every line, and no book or set twice. */
	private static void checkLines(List<OfflineLineInput> lines) {
		if (lines.size() > MAX_LINES) {
			throw ShopSupport.validation("lines", "Use at most 50 lines.");
		}
		Set<UUID> books = new HashSet<>();
		Set<UUID> sets = new HashSet<>();
		for (int i = 0; i < lines.size(); i++) {
			OfflineLineInput line = lines.get(i);
			String at = "lines[" + i + "]";
			if (line == null || (line.bookId() == null) == (line.setId() == null)) {
				throw ShopSupport.validation(at, "Pick a book or a set.");
			}
			if (line.qty() == null || line.qty() < 1 || line.qty() > MAX_QTY) {
				throw ShopSupport.validation(at + ".qty", "Use 1 to 999.");
			}
			if (!validPrice(line.unitPrice())) {
				throw ShopSupport.validation(at + ".unitPrice", "Use a price from 0 with at most 2 decimals.");
			}
			boolean repeated = line.bookId() != null ? !books.add(line.bookId()) : !sets.add(line.setId());
			if (repeated) {
				throw ShopErrors.refuse("offlineLineRepeated");
			}
		}
	}

	/** A price from 0 to the maximum, with at most two decimals. */
	private static boolean validPrice(BigDecimal price) {
		return price != null && price.signum() >= 0 && price.compareTo(MAX_PRICE) <= 0
				&& Math.max(price.stripTrailingZeros().scale(), 0) <= 2;
	}

	/**
	 * The whole-sale discount: a percent (0.01 to 100, rounded to taka), a taka amount, or a new total. Null means none. The discount
	 * may not be more than the subtotal (or, for a new total, the total may not be more than the subtotal).
	 */
	private static Discount discount(OfflineDiscountInput input, BigDecimal subtotal) {
		if (input == null) {
			return new Discount(BigDecimal.ZERO, null);
		}
		String kind = upper(input.kind());
		if (kind == null || !DISCOUNT_KINDS.contains(kind)) {
			throw ShopSupport.validation("saleDiscount.kind", "Choose a percent, a taka amount or a new total.");
		}
		BigDecimal value = input.value();
		if (value == null) {
			throw ShopSupport.validation("saleDiscount.value", "This is required.");
		}
		if ("PERCENT".equals(kind)) {
			if (value.compareTo(new BigDecimal("0.01")) < 0 || value.compareTo(new BigDecimal("100")) > 0
					|| Math.max(value.stripTrailingZeros().scale(), 0) > 2) {
				throw ShopSupport.validation("saleDiscount.value", "Use a percent from 0.01 to 100 with at most 2 decimals.");
			}
			BigDecimal amount = subtotal.multiply(value).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
			return new Discount(amount, value.setScale(2, RoundingMode.HALF_UP));
		}
		if (!validPrice(value)) {
			throw ShopSupport.validation("saleDiscount.value", "Use an amount from 0 with at most 2 decimals.");
		}
		if ("AMOUNT".equals(kind)) {
			if (value.compareTo(subtotal) > 0) {
				throw ShopErrors.refuse("discountTooHigh");
			}
			return new Discount(value.setScale(2, RoundingMode.HALF_UP), null);
		}
		if (value.compareTo(subtotal) > 0) {
			throw ShopErrors.refuse("discountTooHigh");
		}
		return new Discount(subtotal.subtract(value).setScale(2, RoundingMode.HALF_UP), null);
	}

	/**
	 * The courier block of a sale, checked as checkout checks an address: text limits, a normalised phone, an active courier when one is
	 * picked, and the amount to collect from 0 up to the total. Null when the sale is not sent by courier.
	 */
	private CourierRow courier(OfflineCourierInput input, BigDecimal total) {
		if (input == null) {
			return null;
		}
		if (input.collectAmount() == null) {
			throw ShopErrors.refuse("courierMissing");
		}
		String name = ShopSupport.text(input.name(), "courier.name", 120, true);
		String phone = courierPhone(input.phone());
		String district = ShopSupport.text(input.district(), "courier.district", 60, true);
		String area = ShopSupport.text(input.area(), "courier.area", 120, false);
		String addressLine = ShopSupport.text(input.addressLine(), "courier.addressLine", 300, true);
		if (input.courierId() != null && !activeCourier(input.courierId())) {
			throw ShopSupport.validation("courier.courierId", "Choose an active courier.");
		}
		BigDecimal collect = input.collectAmount();
		if (!validPrice(collect) || collect.compareTo(total) > 0) {
			throw ShopSupport.validation("courier.collectAmount", "Use an amount from 0 up to the total.");
		}
		return new CourierRow(name, phone, district, area, addressLine, input.courierId(), collect.setScale(2, RoundingMode.HALF_UP));
	}

	/** The phone as checkout normalises it (+8801… or 01…), or a field error. */
	private static String courierPhone(String value) {
		if (value == null || value.isBlank()) {
			throw ShopSupport.validation("courier.phone", "This is required.");
		}
		try {
			return PhoneNumbers.normalize(value);
		}
		catch (ApiException invalid) {
			throw ShopSupport.validation("courier.phone", "Enter a valid phone number.");
		}
	}

	/** True when the courier exists, is active and is not deleted. */
	private boolean activeCourier(UUID courierId) {
		Integer count = jdbc.queryForObject("select count(*) from shop_couriers where id = ? and active and deleted_at is null",
				Integer.class, courierId);
		return count != null && count > 0;
	}

	/** Each line with its title and the price it lists at now. A missing book or set is a 404. */
	private List<Item> loadItems(List<OfflineLineInput> lines) {
		List<UUID> bookIds = lines.stream().map(OfflineLineInput::bookId).filter(Objects::nonNull).toList();
		Map<UUID, ShopPricing.Price> prices = bookIds.isEmpty() ? Map.of() : pricing.prices(bookIds, pricing.context(null));
		List<Item> items = new ArrayList<>();
		for (OfflineLineInput line : lines) {
			if (line.bookId() != null) {
				String title = bookTitle(line.bookId());
				ShopPricing.Price price = prices.get(line.bookId());
				if (price == null) {
					throw ShopSupport.notFound();
				}
				items.add(new Item(line.bookId(), null, title, price.price().setScale(2, RoundingMode.HALF_UP), line.qty(), line.unitPrice()));
			}
			else {
				SetRow set = setRow(line.setId());
				items.add(new Item(null, line.setId(), set.title(), set.price().setScale(2, RoundingMode.HALF_UP), line.qty(),
						line.unitPrice()));
			}
		}
		return items;
	}

	/** Copies needed per book, in id order: a book line takes its own copies, a set line takes them from each of its books. */
	private Map<UUID, Integer> copies(List<Item> items) {
		Map<UUID, Integer> need = new TreeMap<>();
		for (Item item : items) {
			if (item.bookId() != null) {
				need.merge(item.bookId(), item.qty(), Integer::sum);
				continue;
			}
			for (UUID bookId : jdbc.queryForList(SET_BOOKS_SQL, UUID.class, item.setId())) {
				need.merge(bookId, item.qty(), Integer::sum);
			}
		}
		return need;
	}

	/** Locks each needed book in id order, then refuses when a counted book is short. Nothing is written before this passes. */
	private void lockStock(Map<UUID, Integer> need) {
		boolean lacking = false;
		for (Map.Entry<UUID, Integer> entry : need.entrySet()) {
			List<Integer> counts = jdbc.query("select stock_qty from shop_books where id = ? and deleted_at is null for update",
					(rs, i) -> rs.getObject(1) == null ? null : rs.getInt(1), entry.getKey());
			if (counts.isEmpty()) {
				throw ShopSupport.notFound();
			}
			Integer count = counts.get(0);
			if (count != null && count < entry.getValue()) {
				lacking = true;
			}
		}
		if (lacking) {
			throw ShopErrors.refuse("offlineStockShort");
		}
	}

	private String bookTitle(UUID bookId) {
		List<String> titles = jdbc.query("select title from shop_books where id = ? and deleted_at is null",
				(rs, i) -> rs.getString(1), bookId);
		if (titles.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return titles.get(0);
	}

	private SetRow setRow(UUID setId) {
		List<SetRow> rows = jdbc.query("select title_en, price from shop_sets where id = ? and deleted_at is null",
				(rs, i) -> new SetRow(rs.getString("title_en"), rs.getBigDecimal("price")), setId);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	/** The list price of one book now, as the shop shows it to a visitor. */
	private BigDecimal listPrice(UUID bookId) {
		ShopPricing.Price price = pricing.prices(List.of(bookId), pricing.context(null)).get(bookId);
		if (price == null) {
			throw ShopSupport.notFound();
		}
		return price.price().setScale(2, RoundingMode.HALF_UP);
	}

	private static BigDecimal lineTotal(Item item) {
		return item.unitPrice().multiply(BigDecimal.valueOf(item.qty())).setScale(2, RoundingMode.HALF_UP);
	}

	/** The conditions of the list and the CSV. The method, status and text are checked here. */
	private static Conditions conditions(Filter filter) {
		List<String> parts = new ArrayList<>();
		MapSqlParameterSource params = new MapSqlParameterSource();
		parts.add("true");
		if (filter.from() != null) {
			parts.add("s.sold_on >= :from");
			params.addValue("from", filter.from());
		}
		if (filter.to() != null) {
			parts.add("s.sold_on <= :to");
			params.addValue("to", filter.to());
		}
		String method = upper(filter.method());
		if (method != null) {
			if (!METHODS.contains(method)) {
				throw ShopSupport.validation("method", "Choose cash, bKash, Nagad, card or other.");
			}
			parts.add("s.payment_method = :method");
			params.addValue("method", method);
		}
		if (filter.staff() != null) {
			parts.add("s.created_by = :staff");
			params.addValue("staff", filter.staff());
		}
		String status = upper(filter.status());
		if (status != null && !"ALL".equals(status)) {
			if ("ACTIVE".equals(status)) {
				parts.add("s.voided_at is null");
			}
			else if ("VOID".equals(status)) {
				parts.add("s.voided_at is not null");
			}
			else {
				throw ShopSupport.validation("status", "Choose all, active or void.");
			}
		}
		String q = filter.q() == null || filter.q().isBlank() ? null : filter.q().trim();
		if (q != null) {
			parts.add("(s.sale_code ilike :q or s.buyer_name ilike :q or s.buyer_phone ilike :q"
					+ " or exists (select 1 from shop_offline_sale_items i where i.sale_id = s.id and i.title ilike :q))");
			params.addValue("q", likePattern(q));
		}
		return new Conditions(String.join(" and ", parts), params);
	}

	/** The text as a LIKE pattern, with the LIKE characters escaped so they match only themselves. */
	static String likePattern(String text) {
		String escaped = text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
		return "%" + escaped + "%";
	}

	/** The trimmed, upper-cased text, or null when it is blank. */
	private static String upper(String value) {
		return value == null || value.isBlank() ? null : value.trim().toUpperCase(Locale.ROOT);
	}

	private static OfflineLine line(ResultSet rs, int returnedQty) throws SQLException {
		return new OfflineLine(rs.getObject("id", UUID.class), rs.getObject("book_id", UUID.class), rs.getObject("set_id", UUID.class),
				rs.getString("title"), rs.getInt("qty"), rs.getBigDecimal("unit_price"), rs.getBigDecimal("list_price"),
				rs.getBigDecimal("line_total"), returnedQty);
	}

	/** The sale header. A sale written before the discount columns has no subtotal: its total is the subtotal. */
	private static OfflineSale sale(ResultSet rs, List<OfflineLine> lines, Integer weight, List<ShopReturns.View> returns,
			BigDecimal refunded) throws SQLException {
		BigDecimal subtotal = rs.getBigDecimal("subtotal") == null ? rs.getBigDecimal("total") : rs.getBigDecimal("subtotal");
		OfflineCourier courier = rs.getBoolean("ship_by_courier") ? new OfflineCourier(rs.getString("ship_name"),
				rs.getString("ship_phone"), rs.getString("ship_district"), rs.getString("ship_area"), rs.getString("ship_address"),
				rs.getObject("courier_id", UUID.class), rs.getString("courier_name"), rs.getBigDecimal("collect_amount"), weight) : null;
		int sold = lines.stream().mapToInt(OfflineLine::qty).sum();
		int back = lines.stream().mapToInt(OfflineLine::returnedQty).sum();
		return new OfflineSale(rs.getObject("id", UUID.class), rs.getString("sale_code"), rs.getObject("sold_on", LocalDate.class),
				rs.getString("buyer_name"), rs.getString("buyer_phone"), rs.getString("payment_method"), rs.getString("note"),
				rs.getBigDecimal("list_total"), rs.getBigDecimal("total"), rs.getInt("item_count"), rs.getObject("created_by", UUID.class),
				rs.getString("created_by_name"), instant(rs, "created_at"), instant(rs, "voided_at"), rs.getString("voided_by_name"),
				rs.getString("void_reason"), lines, subtotal, rs.getBigDecimal("sale_discount"),
				rs.getBigDecimal("sale_discount_percent"), courier, rowStatus(instant(rs, "voided_at") != null, sold, back), returns,
				refunded);
	}

	private static OfflineSaleRow row(ResultSet rs) throws SQLException {
		boolean voided = rs.getTimestamp("voided_at") != null;
		return new OfflineSaleRow(rs.getObject("id", UUID.class), rs.getString("sale_code"), rs.getObject("sold_on", LocalDate.class),
				rs.getString("buyer_name"), rs.getString("payment_method"), rs.getBigDecimal("total"), rs.getInt("item_count"),
				rs.getString("created_by_name"), voided,
				rowStatus(voided, rs.getInt("sold_copies"), rs.getInt("returned_copies")));
	}

	/**
	 * The weight of a sale in grams: each book's weight times its copies, a set counting each of its books. Null when no book of the sale
	 * has a weight.
	 */
	private Integer weightGrams(UUID saleId) {
		List<Integer> parts = jdbc.query("""
				select i.qty, b.weight_grams from shop_offline_sale_items i join shop_books b on b.id = i.book_id
				where i.sale_id = ? and i.book_id is not null
				union all
				select i.qty, b.weight_grams from shop_offline_sale_items i join shop_set_books sb on sb.set_id = i.set_id
				join shop_books b on b.id = sb.book_id where i.sale_id = ? and i.set_id is not null
				""", (rs, i) -> {
					Integer grams = rs.getObject("weight_grams", Integer.class);
					return grams == null ? null : grams * rs.getInt("qty");
				}, saleId, saleId);
		int sum = 0;
		boolean known = false;
		for (Integer part : parts) {
			if (part != null) {
				sum += part;
				known = true;
			}
		}
		return known ? sum : null;
	}

	/** CANCELLED when voided; RETURNED when every copy came back; PARTLY_RETURNED when some did; else ACTIVE. */
	static String rowStatus(boolean voided, int sold, int returned) {
		if (voided) {
			return "CANCELLED";
		}
		if (returned <= 0) {
			return "ACTIVE";
		}
		return returned >= sold ? "RETURNED" : "PARTLY_RETURNED";
	}

	private static String csvLine(ResultSet rs) throws SQLException {
		boolean voided = rs.getTimestamp("voided_at") != null;
		return String.join(",", cell(rs.getString("sale_code")), cell(rs.getObject("sold_on", LocalDate.class).toString()),
				cell(rs.getString("buyer_name")), cell(rs.getString("buyer_phone")), cell(rs.getString("payment_method")),
				cell(String.valueOf(rs.getInt("item_count"))), cell(rs.getBigDecimal("total").toPlainString()),
				cell(rs.getBigDecimal("subtotal").toPlainString()), cell(rs.getBigDecimal("sale_discount").toPlainString()),
				cell(rs.getBigDecimal("refunded").toPlainString()),
				cell(rowStatus(voided, rs.getInt("sold_copies"), rs.getInt("returned_copies"))),
				cell(rs.getString("staff_name")), cell(voided ? "yes" : "no"), cell(rs.getString("void_reason")));
	}

	/** A CSV cell: quoted when it needs it, and a leading formula sign is neutralised so a spreadsheet does not run it. */
	private static String cell(String value) {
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

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		Timestamp value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

	/** The WHERE clause of a list, and the parameters it uses. */
	private record Conditions(String sql, MapSqlParameterSource params) {

		/** The same conditions with one more clause. */
		Conditions and(String clause) {
			return new Conditions(sql + " and " + clause, params);
		}

	}

	/** A line to sell: its book or set, its title and list price, the copies and the price charged for one. */
	private record Item(UUID bookId, UUID setId, String title, BigDecimal listPrice, int qty, BigDecimal unitPrice) {
	}

	/** The whole-sale discount in taka, and the percent when it was typed as one. */
	private record Discount(BigDecimal amount, BigDecimal percent) {
	}

	/** A courier block as it is stored, checked. */
	private record CourierRow(String name, String phone, String district, String area, String addressLine, UUID courierId,
			BigDecimal collectAmount) {
	}

	private record SetRow(String title, BigDecimal price) {
	}

	private record Stock(String title, Integer stockQty) {
	}

	private record SaleHead(String saleCode, Instant voidedAt) {
	}

	/** The code, whether it is cancelled, and the total of a sale, read under a lock for a return or a delete. */
	private record SaleTotals(String saleCode, boolean voided, BigDecimal total) {
	}

}
