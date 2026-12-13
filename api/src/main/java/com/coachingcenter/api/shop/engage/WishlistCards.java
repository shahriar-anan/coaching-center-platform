package com.coachingcenter.api.shop.engage;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * A minimal {@code BookCard} (contracts section 4) for the wishlist: the price from {@link ShopPricing}, the availability from
 * {@link ShopStock}, the badges SALE, OWN and LOW only, and no rating. The orchestrator may switch the wishlist to the storefront's
 * card builder after the merge.
 */
@Component
public class WishlistCards {

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopPricing pricing;

	private final ShopSettings settings;

	public WishlistCards(JdbcTemplate jdbc, ShopPricing pricing, ShopSettings settings) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.pricing = pricing;
		this.settings = settings;
	}

	public record WriterRef(UUID id, String nameEn, String nameBn) {
	}

	public record Rating(double average, int count) {
	}

	public record BookCard(UUID id, String title, String subtitle, String language, List<WriterRef> writers, String publisher,
			String coverUrl, ShopPricing.Price price, String availability, Integer stockLeft, List<String> badges, Rating rating,
			boolean own, UUID categoryId) {
	}

	/** The cards of the given published books, in the order given. Ids of books that are gone or not published are left out. */
	@Transactional(readOnly = true)
	public List<BookCard> build(List<UUID> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		MapSqlParameterSource params = new MapSqlParameterSource("ids", ids);
		Map<UUID, ShopPricing.Price> prices = pricing.prices(ids, pricing.context(ShopSupport.actorIdOrNull()));
		Map<UUID, List<WriterRef>> writers = writersOf(params);
		ShopSettings.Values values = settings.get();
		Map<UUID, BookCard> cards = new HashMap<>();
		jdbc.query("""
				select id, title, subtitle, language, publisher, cover_stored_name, updated_at, own, stock_qty, manual_in_stock,
				       low_stock_level, category_id
				from shop_books where id in (:ids) and deleted_at is null and status = 'PUBLISHED'
				""", params, rs -> {
			UUID id = rs.getObject("id", UUID.class);
			ShopPricing.Price price = prices.get(id);
			if (price == null) {
				return;
			}
			Integer stockQty = rs.getObject("stock_qty", Integer.class);
			Integer lowLevel = rs.getObject("low_stock_level", Integer.class);
			String availability = ShopStock.availability(stockQty, rs.getBoolean("manual_in_stock"), lowLevel,
					values.lowStockDefault());
			boolean own = rs.getBoolean("own");
			List<String> badges = new ArrayList<>();
			if (price.price().compareTo(price.listPrice()) < 0) {
				badges.add("SALE");
			}
			if (own) {
				badges.add("OWN");
			}
			if (ShopStock.LOW.equals(availability)) {
				badges.add("LOW");
			}
			String cover = rs.getString("cover_stored_name") == null ? null
					: "/api/v1/public/shop/books/" + id + "/cover?v=" + rs.getTimestamp("updated_at").getTime();
			cards.put(id, new BookCard(id, rs.getString("title"), rs.getString("subtitle"), rs.getString("language"),
					writers.getOrDefault(id, List.of()), rs.getString("publisher"), cover, price, availability,
					ShopStock.LOW.equals(availability) ? stockQty : null, badges, null, own,
					rs.getObject("category_id", UUID.class)));
		});
		List<BookCard> ordered = new ArrayList<>();
		for (UUID id : ids) {
			BookCard card = cards.get(id);
			if (card != null) {
				ordered.add(card);
			}
		}
		return ordered;
	}

	private Map<UUID, List<WriterRef>> writersOf(MapSqlParameterSource params) {
		Map<UUID, List<WriterRef>> found = new HashMap<>();
		jdbc.query("""
				select bw.book_id, w.id, w.name_en, w.name_bn
				from shop_book_writers bw join shop_writers w on w.id = bw.writer_id
				where bw.book_id in (:ids) and w.deleted_at is null
				order by bw.book_id, bw.position
				""", params, rs -> {
			found.computeIfAbsent(rs.getObject(1, UUID.class), key -> new ArrayList<>())
				.add(new WriterRef(rs.getObject(2, UUID.class), rs.getString(3), rs.getString(4)));
		});
		return found;
	}

}
