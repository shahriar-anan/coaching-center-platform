package com.coachingcenter.api.shop.slips;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * The courier slips (contracts 3.7): one slip for an offline sale sent by courier, or one for each of up to 50 online orders. The sender
 * comes from the bookstore settings. The queries are written here, not borrowed from the sale or order services.
 */
@Service
public class ShopSlipService {

	/** The most online orders one request takes. */
	static final int MAX_ORDERS = 50;

	/** The whole answer: who sends the parcels, and one slip per parcel. */
	public record SlipSheet(SlipSender sender, List<Slip> slips) {
	}

	/** The shop as the sender of a parcel. Phone and address are left out when empty. */
	public record SlipSender(String name, String phone, String address) {
	}

	/**
	 * One parcel. {@code collect} is what the courier collects on delivery (0 when paid); {@code weightGrams} is null when no book has a
	 * weight.
	 */
	public record Slip(String code, LocalDate date, SlipRecipient recipient, String courierName, BigDecimal collect, Integer weightGrams,
			int copies, List<SlipLine> lines) {
	}

	/** Where the parcel goes. Empty fields are left out; a pickup order has only the name and phone. */
	public record SlipRecipient(String name, String phone, String district, String area, String addressLine) {
	}

	/** One line of the contents. */
	public record SlipLine(String title, int qty) {
	}

	private final JdbcTemplate jdbc;

	private final ShopAccess access;

	private final ShopSettings settings;

	public ShopSlipService(JdbcTemplate jdbc, ShopAccess access, ShopSettings settings) {
		this.jdbc = jdbc;
		this.access = access;
		this.settings = settings;
	}

	/** Exactly one of {@code saleId} and {@code orders} (comma-separated ids). Unknown ids are not found; a sale without courier is refused. */
	@Transactional(readOnly = true)
	public SlipSheet sheet(UUID saleId, String orders) {
		access.require(Permissions.SHOP_ORDERS);
		boolean hasOrders = orders != null && !orders.isBlank();
		if ((saleId != null) == hasOrders) {
			throw ShopSupport.validation("sale", "Choose one offline sale or some online orders.");
		}
		ShopSettings.Values values = settings.get();
		SlipSender sender = new SlipSender(values.slipSenderName(), blankToNull(values.slipSenderPhone()),
				blankToNull(values.slipSenderAddress()));
		List<Slip> slips = saleId != null ? List.of(offlineSlip(saleId)) : parseIds(orders).stream().map(this::onlineSlip).toList();
		return new SlipSheet(sender, slips);
	}

	private Slip offlineSlip(UUID saleId) {
		String sql = """
				select s.sale_code, s.sold_on, s.ship_by_courier, s.ship_name, s.ship_phone, s.ship_district, s.ship_area,
				    s.ship_address, s.collect_amount, c.name as courier_name,
				    (select coalesce(sum(i.qty), 0) from shop_offline_sale_items i where i.sale_id = s.id) as copies
				from shop_offline_sales s left join shop_couriers c on c.id = s.courier_id
				where s.id = ?
				""";
		List<Slip> found = jdbc.query(sql, (rs, i) -> {
			if (!rs.getBoolean("ship_by_courier")) {
				throw ShopErrors.refuse("slipNoCourier");
			}
			SlipRecipient recipient = new SlipRecipient(nonNull(rs.getString("ship_name")), nonNull(rs.getString("ship_phone")),
					rs.getString("ship_district"), rs.getString("ship_area"), rs.getString("ship_address"));
			return new Slip(rs.getString("sale_code"), rs.getDate("sold_on").toLocalDate(), recipient, rs.getString("courier_name"),
					money(rs.getBigDecimal("collect_amount")), null, rs.getInt("copies"), List.of());
		}, saleId);
		Slip head = first(found);
		String weighed = """
				select i.qty, b.weight_grams from shop_offline_sale_items i join shop_books b on b.id = i.book_id
				where i.sale_id = ? and i.book_id is not null
				union all
				select i.qty, b.weight_grams from shop_offline_sale_items i join shop_set_books sb on sb.set_id = i.set_id
				join shop_books b on b.id = sb.book_id where i.sale_id = ? and i.set_id is not null
				""";
		return withDetails(head, weightOf(weighed, saleId, saleId),
				lines("select title, qty from shop_offline_sale_items where sale_id = ? order by position", saleId));
	}

	private Slip onlineSlip(UUID orderId) {
		String sql = """
				select o.order_code, (o.created_at at time zone 'Asia/Dhaka')::date as day, o.payment_kind, o.status, o.due,
				    o.recipient_name, o.phone, o.district, o.area, o.address_line, c.name as courier_name,
				    (select coalesce(sum(i.qty), 0) from shop_order_items i where i.order_id = o.id) as copies
				from shop_orders o left join shop_couriers c on c.id = o.courier_id
				where o.id = ?
				""";
		List<Slip> found = jdbc.query(sql, (rs, i) -> {
			boolean cod = "COD".equals(rs.getString("payment_kind"));
			boolean cancelled = List.of("CANCELLED", "RETURNED", "EXPIRED").contains(rs.getString("status"));
			BigDecimal collect = cod && !cancelled ? money(rs.getBigDecimal("due")) : money(null);
			SlipRecipient recipient = new SlipRecipient(nonNull(rs.getString("recipient_name")), nonNull(rs.getString("phone")),
					rs.getString("district"), rs.getString("area"), rs.getString("address_line"));
			return new Slip(rs.getString("order_code"), rs.getDate("day").toLocalDate(), recipient, rs.getString("courier_name"), collect,
					null, rs.getInt("copies"), List.of());
		}, orderId);
		Slip head = first(found);
		return withDetails(head, weightOf("select i.qty, b.weight_grams from shop_order_items i join shop_books b on b.id = i.book_id"
				+ " where i.order_id = ?", orderId),
				lines("select title, qty from shop_order_items where order_id = ? order by title", orderId));
	}

	private static Slip withDetails(Slip head, Integer weightGrams, List<SlipLine> lines) {
		return new Slip(head.code(), head.date(), head.recipient(), head.courierName(), head.collect(), weightGrams, head.copies(), lines);
	}

	/** Grams of the lines whose book has a weight; null when no line has one (the printed slip shows a dash then). */
	private Integer weightOf(String sql, Object... args) {
		int[] totals = { 0, 0 };
		jdbc.query(sql, rs -> {
			if (rs.getObject(2) != null) {
				totals[0] += rs.getInt(1) * rs.getInt(2);
				totals[1]++;
			}
		}, args);
		return totals[1] == 0 ? null : totals[0];
	}

	private List<SlipLine> lines(String sql, UUID id) {
		return jdbc.query(sql, (rs, i) -> new SlipLine(rs.getString("title"), rs.getInt("qty")), id);
	}

	private static Slip first(List<Slip> found) {
		if (found.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return found.get(0);
	}

	/** The ids in the order given, without repeats. None, more than 50, or one that is not an id is refused. */
	private static List<UUID> parseIds(String orders) {
		List<String> parts = Arrays.stream(orders.split(",")).map(String::trim).filter(part -> !part.isEmpty()).distinct().toList();
		if (parts.isEmpty()) {
			throw ShopSupport.validation("orders", "Choose at least one order.");
		}
		if (parts.size() > MAX_ORDERS) {
			throw ShopErrors.refuse("slipTooMany");
		}
		return parts.stream().map(part -> {
			try {
				return UUID.fromString(part);
			}
			catch (IllegalArgumentException exception) {
				throw ShopSupport.validation("orders", "Choose orders by their ids.");
			}
		}).toList();
	}

	private static BigDecimal money(BigDecimal value) {
		return value == null ? BigDecimal.ZERO.setScale(2) : value;
	}

	private static String nonNull(String value) {
		return value == null ? "" : value;
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value;
	}

}
