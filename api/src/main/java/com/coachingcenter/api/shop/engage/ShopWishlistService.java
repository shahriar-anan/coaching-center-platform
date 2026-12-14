package com.coachingcenter.api.shop.engage;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.BookCards;
import com.coachingcenter.api.shop.store.StoreViews.BookCard;

/** A student's wishlist of printed books (the heart on a book). Only published books can be added; newest first. */
@Service
public class ShopWishlistService {

	private static final String LIVE_IDS = """
			select w.book_id from shop_wishlist w
			  join shop_books b on b.id = w.book_id and b.deleted_at is null and b.status = 'PUBLISHED'
			where w.user_id = ?
			order by w.created_at desc, w.book_id
			""";

	private final JdbcTemplate jdbc;

	private final BookCards cards;

	private final ShopPricing pricing;

	public ShopWishlistService(JdbcTemplate jdbc, BookCards cards, ShopPricing pricing) {
		this.jdbc = jdbc;
		this.cards = cards;
		this.pricing = pricing;
	}

	@Transactional(readOnly = true)
	public List<BookCard> list() {
		UUID me = ShopSupport.actorId();
		List<BookCards.Row> rows = jdbc.query("select " + BookCards.COLUMNS + """
				 from shop_wishlist w
				  join shop_books b on b.id = w.book_id and b.deleted_at is null and b.status = 'PUBLISHED'
				where w.user_id = ?
				order by w.created_at desc, w.book_id
				""", (rs, i) -> BookCards.Row.map(rs), me);
		return cards.session(pricing.context(me)).cards(rows);
	}

	@Transactional(readOnly = true)
	public List<String> idList() {
		return ids(ShopSupport.actorId()).stream().map(UUID::toString).toList();
	}

	/** Idempotent: a book already on the list changes nothing. */
	@Transactional
	public void add(UUID bookId) {
		UUID me = ShopSupport.actorId();
		EngageSupport.requirePublished(jdbc, bookId);
		jdbc.update("""
				insert into shop_wishlist (user_id, book_id, created_at) values (?, ?, now())
				on conflict (user_id, book_id) do nothing
				""", me, bookId);
	}

	@Transactional
	public void remove(UUID bookId) {
		jdbc.update("delete from shop_wishlist where user_id = ? and book_id = ?", ShopSupport.actorId(), bookId);
	}

	private List<UUID> ids(UUID me) {
		return jdbc.query(LIVE_IDS, (rs, i) -> rs.getObject(1, UUID.class), me);
	}

}
