package com.coachingcenter.api.shop.engage;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.coachingcenter.api.shop.ShopNotices;
import com.coachingcenter.api.shop.ShopRestock;
import com.coachingcenter.api.shop.ShopStock;

/**
 * Tells every student who waits for a book that it is back. The notices are written after the change that made the book buyable has
 * committed, in their own transaction, so a rolled-back change tells nobody. Each waiting student is told once: the notice and the
 * notified mark commit together. A failure is logged and does not undo the stock change.
 */
@Service
@Primary
public class ShopRestockService implements ShopRestock {

	private static final Logger log = LoggerFactory.getLogger(ShopRestockService.class);

	private final JdbcTemplate jdbc;

	private final ShopNotices notices;

	private final TransactionTemplate ownTransaction;

	private final Clock clock;

	public ShopRestockService(JdbcTemplate jdbc, ShopNotices notices, PlatformTransactionManager transactions, Clock clock) {
		this.jdbc = jdbc;
		this.notices = notices;
		this.clock = clock;
		this.ownTransaction = new TransactionTemplate(transactions);
		this.ownTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	@Override
	public void bookAvailable(UUID bookId) {
		if (TransactionSynchronizationManager.isSynchronizationActive()) {
			TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
				@Override
				public void afterCommit() {
					deliver(bookId);
				}
			});
			return;
		}
		deliver(bookId);
	}

	private void deliver(UUID bookId) {
		try {
			ownTransaction.executeWithoutResult(status -> notifyWaiting(bookId));
		}
		catch (RuntimeException failure) {
			log.warn("back-in-stock notices for book {} were not written: {}", bookId, failure.getMessage());
		}
	}

	private void notifyWaiting(UUID bookId) {
		if (!buyable(bookId)) {
			return;
		}
		List<UUID> waiting = jdbc.query("""
				select user_id from shop_stock_alerts where book_id = ? and notified_at is null
				order by created_at, user_id for update
				""", (rs, i) -> rs.getObject(1, UUID.class), bookId);
		Timestamp now = Timestamp.from(clock.instant());
		for (UUID userId : waiting) {
			notices.backInStock(userId, bookId);
			jdbc.update("update shop_stock_alerts set notified_at = ? where user_id = ? and book_id = ?", now, userId, bookId);
		}
	}

	/** Still on sale and buyable now: a book taken off sale again in the meantime tells nobody. */
	private boolean buyable(UUID bookId) {
		List<Stock> rows = jdbc.query("""
				select stock_qty, manual_in_stock from shop_books where id = ? and deleted_at is null and status = 'PUBLISHED'
				""", (rs, i) -> new Stock(rs.getObject("stock_qty", Integer.class), rs.getBoolean("manual_in_stock")), bookId);
		return !rows.isEmpty() && ShopStock.buyable(rows.get(0).quantity(), rows.get(0).manualInStock());
	}

	private record Stock(Integer quantity, boolean manualInStock) {
	}

}
