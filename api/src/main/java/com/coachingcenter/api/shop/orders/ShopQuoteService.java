package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * Prices a cart (contracts 3.1 quote). Checkout uses the same answer: it refuses while any line has a problem, and charges the total the
 * quote gives. Books are priced by {@link ShopPricing}; a set has its own fixed price and is buyable only when every book in it is.
 */
@Service
public class ShopQuoteService {

	/** The most copies of one book or set in one order. */
	public static final int MAX_QTY = 20;

	/** The most lines a cart may have. */
	public static final int MAX_LINES = 100;

	private static final String PUBLISHED = "PUBLISHED";

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopSettings settings;

	private final ShopPricing pricing;

	public ShopQuoteService(JdbcTemplate jdbc, ShopSettings settings, ShopPricing pricing) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.settings = settings;
		this.pricing = pricing;
	}

	/** The quote for a cart, for the signed-in caller ({@code userId}) or a visitor (null). */
	@Transactional(readOnly = true)
	public ShopQuote quote(List<ShopCartItem> items, String deliveryKind, UUID userId) {
		List<ShopCartItem> cart = merge(items);
		String kind = deliveryKind(deliveryKind);
		ShopSettings.Values values = settings.get();
		Set<UUID> bookIds = new HashSet<>();
		Set<UUID> setIds = new HashSet<>();
		for (ShopCartItem item : cart) {
			if (item.bookId() != null) {
				bookIds.add(item.bookId());
			}
			else {
				setIds.add(item.setId());
			}
		}
		Map<UUID, BookRow> books = books(bookIds);
		Map<UUID, ShopPricing.Price> prices = pricing.prices(bookIds, pricing.context(userId));
		Map<UUID, SetRow> sets = sets(setIds);
		Map<UUID, List<SetBook>> setBooks = setBooks(setIds);
		// A set is compared with what its books cost one by one today, as the set page does.
		Map<UUID, ShopPricing.Price> memberPrices = pricing.prices(
				setBooks.values().stream().flatMap(List::stream).map(SetBook::id).distinct().toList(), pricing.context(userId));

		List<ShopQuote.Line> lines = new ArrayList<>();
		for (ShopCartItem item : cart) {
			lines.add(item.bookId() != null ? bookLine(item, books.get(item.bookId()), prices.get(item.bookId()))
					: setLine(item, sets.get(item.setId()), setBooks.getOrDefault(item.setId(), List.of()), memberPrices));
		}
		lines = shareStock(lines, books, setBooks);
		BigDecimal subtotal = BigDecimal.ZERO;
		BigDecimal listTotal = BigDecimal.ZERO;
		for (ShopQuote.Line line : lines) {
			if (line.problem() == null) {
				subtotal = subtotal.add(line.lineTotal());
				listTotal = listTotal.add(line.listPrice().multiply(BigDecimal.valueOf(line.qty())));
			}
		}
		BigDecimal fee = deliveryFee(kind, subtotal, values);
		BigDecimal total = subtotal.add(fee == null ? BigDecimal.ZERO : fee);
		String codBlocked = codBlockedReason(values, userId);
		return new ShopQuote(lines, subtotal, listTotal, fee, values.freeFrom(), total,
				values.codEnabled() && codBlocked == null, values.pickupEnabled(), codBlocked);
	}

	/**
	 * Checks the stock across lines: a book bought on its own and inside a set, or inside two sets, needs the copies of all of them. A line
	 * that fits alone but not beside the others is marked: NOT_ENOUGH_STOCK with the copies it may still have, or SHARED_STOCK when the
	 * others take every copy. Books without a count are never short.
	 */
	static List<ShopQuote.Line> shareStock(List<ShopQuote.Line> lines, Map<UUID, BookRow> books, Map<UUID, List<SetBook>> setBooks) {
		Map<UUID, Integer> stock = new HashMap<>();
		books.values().forEach(row -> {
			if (row.stockQty() != null) {
				stock.put(row.id(), row.stockQty());
			}
		});
		setBooks.values().forEach(members -> members.forEach(member -> {
			if (member.stockQty() != null) {
				stock.put(member.id(), member.stockQty());
			}
		}));
		Map<UUID, Integer> need = new HashMap<>();
		for (ShopQuote.Line line : lines) {
			if (line.problem() == null) {
				for (UUID bookId : uses(line, setBooks)) {
					need.merge(bookId, line.qty(), Integer::sum);
				}
			}
		}
		List<ShopQuote.Line> out = new ArrayList<>();
		for (ShopQuote.Line line : lines) {
			Integer most = null;
			if (line.problem() == null) {
				for (UUID bookId : uses(line, setBooks)) {
					Integer count = stock.get(bookId);
					if (count == null || need.get(bookId) <= count) {
						continue;
					}
					int left = count - (need.get(bookId) - line.qty());
					most = most == null ? left : Math.min(most, left);
				}
			}
			if (most == null || most >= line.qty()) {
				out.add(line);
				continue;
			}
			boolean none = most <= 0;
			out.add(new ShopQuote.Line(line.bookId(), line.setId(), line.title(), line.coverUrl(), line.unitPrice(), line.listPrice(),
					line.qty(), line.lineTotal(), none ? ShopQuote.SHARED_STOCK : ShopQuote.NOT_ENOUGH_STOCK, none ? null : most));
		}
		return out;
	}

	/** The books a line takes copies of: its own book, or each book of its set. */
	private static List<UUID> uses(ShopQuote.Line line, Map<UUID, List<SetBook>> setBooks) {
		if (line.bookId() != null) {
			return List.of(line.bookId());
		}
		return setBooks.getOrDefault(line.setId(), List.of()).stream().map(SetBook::id).distinct().toList();
	}

	/** The cart lines with one line per book or set, quantities added up, and the rules checked: one of book or set, 1 to 20 copies. */
	static List<ShopCartItem> merge(List<ShopCartItem> items) {
		if (items == null) {
			return List.of();
		}
		if (items.size() > MAX_LINES) {
			throw ShopSupport.validation("items", "Use at most " + MAX_LINES + " lines.");
		}
		Map<String, ShopCartItem> merged = new LinkedHashMap<>();
		for (ShopCartItem item : items) {
			if (item == null || (item.bookId() == null) == (item.setId() == null)) {
				throw ShopSupport.validation("items", "Each line needs one book or one set.");
			}
			if (item.qty() < 1) {
				throw ShopSupport.validation("qty", "Use at least 1.");
			}
			if (item.qty() > MAX_QTY) {
				throw ShopErrors.refuse("tooManyOfOne");
			}
			String key = item.bookId() != null ? "book:" + item.bookId() : "set:" + item.setId();
			ShopCartItem previous = merged.get(key);
			int qty = (previous == null ? 0 : previous.qty()) + item.qty();
			if (qty > MAX_QTY) {
				throw ShopErrors.refuse("tooManyOfOne");
			}
			merged.put(key, new ShopCartItem(item.bookId(), item.setId(), qty));
		}
		return List.copyOf(merged.values());
	}

	/** INSIDE, OUTSIDE, PICKUP, or null before the buyer chose; anything else is a validation error. */
	static String deliveryKind(String value) {
		if (value == null) {
			return null;
		}
		if (ShopOrderKinds.INSIDE.equals(value) || ShopOrderKinds.OUTSIDE.equals(value) || ShopOrderKinds.PICKUP.equals(value)) {
			return value;
		}
		throw ShopSupport.validation("deliveryKind", "Choose a delivery option.");
	}

	/** Pickup is free; delivery is the flat fee for the area, waived when the subtotal reaches the free-delivery amount. */
	static BigDecimal deliveryFee(String kind, BigDecimal subtotal, ShopSettings.Values values) {
		if (kind == null) {
			return null;
		}
		if (ShopOrderKinds.PICKUP.equals(kind)) {
			return BigDecimal.ZERO;
		}
		if (values.freeFrom() != null && subtotal.compareTo(values.freeFrom()) >= 0) {
			return BigDecimal.ZERO;
		}
		return ShopOrderKinds.INSIDE.equals(kind) ? values.insideFee() : values.outsideFee();
	}

	/**
	 * Why cash on delivery is not open to this caller, or null when it is open (settings on, not blocked, fewer open COD orders than the
	 * limit). A block matches the account, or the phone of the account's last address.
	 */
	private String codBlockedReason(ShopSettings.Values values, UUID userId) {
		if (!values.codEnabled() || userId == null) {
			return null;
		}
		if (blocked(userId, lastPhone(userId))) {
			return ShopQuote.BLOCKED;
		}
		Long open = jdbc.queryForObject("""
				select count(*) from shop_orders where user_id = :user and payment_kind = 'COD'
				  and status in ('PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED')
				""", new MapSqlParameterSource("user", userId), Long.class);
		return open != null && open >= values.codMaxOpen() ? ShopQuote.TOO_MANY_OPEN : null;
	}

	private String lastPhone(UUID userId) {
		List<String> phones = jdbc.query("select phone from shop_orders where user_id = :user order by created_at desc limit 1",
				new MapSqlParameterSource("user", userId), (rs, i) -> rs.getString(1));
		return phones.isEmpty() ? null : phones.get(0);
	}

	private boolean blocked(UUID userId, String phone) {
		Boolean byUser = jdbc.queryForObject(
				"select exists (select 1 from shop_cod_blocks where user_id = :user and deleted_at is null)",
				new MapSqlParameterSource("user", userId), Boolean.class);
		if (Boolean.TRUE.equals(byUser)) {
			return true;
		}
		return phoneBlocked(phone);
	}

	/** Is this phone number blocked from cash on delivery? */
	boolean phoneBlocked(String phone) {
		if (phone == null || phone.isBlank()) {
			return false;
		}
		Boolean byPhone = jdbc.queryForObject(
				"select exists (select 1 from shop_cod_blocks where phone = :phone and deleted_at is null)",
				new MapSqlParameterSource("phone", phone), Boolean.class);
		return Boolean.TRUE.equals(byPhone);
	}

	private ShopQuote.Line bookLine(ShopCartItem item, BookRow row, ShopPricing.Price price) {
		if (row == null || !PUBLISHED.equals(row.status()) || price == null) {
			return gone(item);
		}
		BigDecimal unit = price.price();
		String problem = null;
		Integer maxQty = null;
		if (!ShopStock.buyable(row.stockQty(), row.manualInStock())) {
			problem = ShopQuote.OUT_OF_STOCK;
		}
		else if (row.stockQty() != null && item.qty() > row.stockQty()) {
			problem = ShopQuote.NOT_ENOUGH_STOCK;
			maxQty = row.stockQty();
		}
		String cover = row.hasCover() ? "/api/v1/public/shop/books/" + row.id() + "/cover" : null;
		return new ShopQuote.Line(item.bookId(), null, row.title(), cover, unit, price.listPrice(), item.qty(),
				unit.multiply(BigDecimal.valueOf(item.qty())), problem, maxQty);
	}

	private ShopQuote.Line setLine(ShopCartItem item, SetRow set, List<SetBook> members,
			Map<UUID, ShopPricing.Price> memberPrices) {
		if (set == null || !PUBLISHED.equals(set.status())) {
			return gone(item);
		}
		BigDecimal listUnit = BigDecimal.ZERO;
		boolean allBuyable = !members.isEmpty();
		Integer lowest = null;
		for (SetBook member : members) {
			ShopPricing.Price single = memberPrices.get(member.id());
			listUnit = listUnit.add(single != null ? single.price() : member.listPrice());
			if (!member.alive() || !PUBLISHED.equals(member.status()) || !ShopStock.buyable(member.stockQty(), member.manualInStock())) {
				allBuyable = false;
			}
			if (member.stockQty() != null && (lowest == null || member.stockQty() < lowest)) {
				lowest = member.stockQty();
			}
		}
		BigDecimal unit = set.price();
		listUnit = listUnit.max(unit);
		String problem = null;
		Integer maxQty = null;
		if (!allBuyable) {
			problem = ShopQuote.OUT_OF_STOCK;
		}
		else if (lowest != null && item.qty() > lowest) {
			problem = ShopQuote.NOT_ENOUGH_STOCK;
			maxQty = lowest;
		}
		String title = set.titleEn() != null && !set.titleEn().isBlank() ? set.titleEn() : set.titleBn();
		return new ShopQuote.Line(null, item.setId(), title, null, unit, listUnit, item.qty(),
				unit.multiply(BigDecimal.valueOf(item.qty())), problem, maxQty);
	}

	/** A line whose book or set is no longer sold. Its title is left out, so a draft's name never reaches a visitor. */
	private static ShopQuote.Line gone(ShopCartItem item) {
		return new ShopQuote.Line(item.bookId(), item.setId(), "", null, BigDecimal.ZERO, BigDecimal.ZERO, item.qty(),
				BigDecimal.ZERO, ShopQuote.GONE, null);
	}

	private Map<UUID, BookRow> books(Collection<UUID> ids) {
		Map<UUID, BookRow> found = new HashMap<>();
		if (ids.isEmpty()) {
			return found;
		}
		jdbc.query("""
				select id, title, status, stock_qty, manual_in_stock, cover_stored_name from shop_books
				where id in (:ids) and deleted_at is null
				""", new MapSqlParameterSource("ids", ids), rs -> {
			UUID id = rs.getObject("id", UUID.class);
			found.put(id, new BookRow(id, rs.getString("title"), rs.getString("status"), nullableInt(rs.getObject("stock_qty")),
					rs.getBoolean("manual_in_stock"), rs.getString("cover_stored_name") != null));
		});
		return found;
	}

	private Map<UUID, SetRow> sets(Collection<UUID> ids) {
		Map<UUID, SetRow> found = new HashMap<>();
		if (ids.isEmpty()) {
			return found;
		}
		jdbc.query("select id, title_en, title_bn, status, price from shop_sets where id in (:ids) and deleted_at is null",
				new MapSqlParameterSource("ids", ids), rs -> {
					UUID id = rs.getObject("id", UUID.class);
					found.put(id, new SetRow(id, rs.getString("title_en"), rs.getString("title_bn"), rs.getString("status"),
							rs.getBigDecimal("price")));
				});
		return found;
	}

	private Map<UUID, List<SetBook>> setBooks(Collection<UUID> setIds) {
		Map<UUID, List<SetBook>> found = new HashMap<>();
		if (setIds.isEmpty()) {
			return found;
		}
		jdbc.query("""
				select sb.set_id, b.id, b.status, b.stock_qty, b.manual_in_stock, b.list_price, b.deleted_at is null as alive
				from shop_set_books sb join shop_books b on b.id = sb.book_id
				where sb.set_id in (:ids) order by sb.position
				""", new MapSqlParameterSource("ids", setIds), rs -> {
					found.computeIfAbsent(rs.getObject("set_id", UUID.class), key -> new ArrayList<>()).add(new SetBook(
							rs.getObject("id", UUID.class), rs.getString("status"), nullableInt(rs.getObject("stock_qty")), rs.getBoolean("manual_in_stock"),
							rs.getBigDecimal("list_price"), rs.getBoolean("alive")));
				});
		return found;
	}

	private static Integer nullableInt(Object value) {
		return value == null ? null : ((Number) value).intValue();
	}

	private record BookRow(UUID id, String title, String status, Integer stockQty, boolean manualInStock, boolean hasCover) {
	}

	private record SetRow(UUID id, String titleEn, String titleBn, String status, BigDecimal price) {
	}

	private record SetBook(UUID id, String status, Integer stockQty, boolean manualInStock, BigDecimal listPrice, boolean alive) {
	}

}
