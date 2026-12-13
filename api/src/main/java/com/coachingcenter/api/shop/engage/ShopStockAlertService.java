package com.coachingcenter.api.shop.engage;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopStock;
import com.coachingcenter.api.shop.ShopSupport;

/**
 * "Notify me when it is back": a student waits for a book that is not buyable. A book that can be bought now stores nothing. Once the
 * student is told ({@link ShopRestockService}), the alert stays with a notified mark; asking again on a book that is out re-arms it.
 */
@Service
public class ShopStockAlertService {

	private final JdbcTemplate jdbc;

	public ShopStockAlertService(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** The books the student is still waiting for, newest first. */
	@Transactional(readOnly = true)
	public List<String> waitingIds() {
		return jdbc.query("""
				select a.book_id from shop_stock_alerts a
				  join shop_books b on b.id = a.book_id and b.deleted_at is null and b.status = 'PUBLISHED'
				where a.user_id = ? and a.notified_at is null
				order by a.created_at desc, a.book_id
				""", (rs, i) -> rs.getObject(1, UUID.class).toString(), ShopSupport.actorId());
	}

	/** Starts waiting for a published book that is out of stock. Nothing is stored for a book that can be bought now. */
	@Transactional
	public void put(UUID bookId) {
		UUID me = ShopSupport.actorId();
		EngageSupport.requirePublished(jdbc, bookId);
		Stock stock = jdbc.queryForObject("select stock_qty, manual_in_stock from shop_books where id = ?", (rs, i) -> new Stock(
				rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock")), bookId);
		if (ShopStock.buyable(stock.quantity(), stock.manualInStock())) {
			return;
		}
		jdbc.update("""
				insert into shop_stock_alerts (user_id, book_id, created_at, notified_at) values (?, ?, now(), null)
				on conflict (user_id, book_id) do update set notified_at = null where shop_stock_alerts.notified_at is not null
				""", me, bookId);
	}

	@Transactional
	public void remove(UUID bookId) {
		jdbc.update("delete from shop_stock_alerts where user_id = ? and book_id = ?", ShopSupport.actorId(), bookId);
	}

	private record Stock(Integer quantity, boolean manualInStock) {
	}

}
