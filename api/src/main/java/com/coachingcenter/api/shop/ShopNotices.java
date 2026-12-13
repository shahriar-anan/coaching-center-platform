package com.coachingcenter.api.shop;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.staffnotifications.StaffNotificationKind;
import com.coachingcenter.api.staffnotifications.StaffNotificationWriter;
import com.coachingcenter.api.staffnotifications.StaffTasks;

/** The bookstore's notices to students (the inbox) and to staff (the bell). Every notice has a key, so a repeat writes nothing. */
@Component
public class ShopNotices {

	public static final String ORDER_CONFIRMED = "BOOK_ORDER_CONFIRMED";

	public static final String ORDER_SHIPPED = "BOOK_ORDER_SHIPPED";

	public static final String ORDER_READY = "BOOK_ORDER_READY";

	public static final String ORDER_DELIVERED = "BOOK_ORDER_DELIVERED";

	public static final String ORDER_CANCELLED = "BOOK_ORDER_CANCELLED";

	public static final String BACK_IN_STOCK = "BOOK_BACK_IN_STOCK";

	private static final String INSERT = """
			insert into student_notices (id, user_id, kind, message_key, shop_order_id, shop_book_id, created_at)
			select ?, u.id, ?, ?, ?, ?, ?
			from users u
			where u.id = ? and u.role = 'STUDENT' and u.status = 'ACTIVE' and u.deleted_at is null
			on conflict (kind, message_key) do nothing
			""";

	private static final String STAFF_SQL = "select id from users where role in ('MASTER_ADMIN', 'SYSTEM_ADMIN') "
			+ "and status = 'ACTIVE' and deleted_at is null order by id";

	private final JdbcTemplate jdbc;

	private final StaffNotificationWriter staff;

	private final Clock clock;

	public ShopNotices(JdbcTemplate jdbc, StaffNotificationWriter staff, Clock clock) {
		this.jdbc = jdbc;
		this.staff = staff;
		this.clock = clock;
	}

	/** A status notice to the buyer of an order; one per order and kind. */
	@Transactional
	public void orderNotice(UUID orderId, String kind) {
		List<UUID> buyers = jdbc.queryForList("select user_id from shop_orders where id = ?", UUID.class, orderId);
		if (buyers.isEmpty()) {
			return;
		}
		insert(buyers.get(0), kind, orderId + ":" + kind, orderId, null);
	}

	@Transactional
	public void backInStock(UUID userId, UUID bookId) {
		insert(userId, BACK_IN_STOCK, userId + ":" + bookId + ":" + clock.instant().toEpochMilli(), null, bookId);
	}

	private void insert(UUID userId, String kind, String key, UUID orderId, UUID bookId) {
		jdbc.update(INSERT, UUID.randomUUID(), kind, key, orderId, bookId, Timestamp.from(clock.instant()), userId);
	}

	/** Clears a finished bookstore task for every admin who was told about it. */
	@Transactional
	public void done(String taskKey) {
		staff.complete(taskKey);
	}

	/** Tells the admins that an order needs action. */
	@Transactional
	public void newOrder(UUID orderId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select order_code, total from shop_orders where id = ?", orderId);
		if (rows.isEmpty()) {
			return;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("orderNo", rows.get(0).get("order_code"));
		payload.put("amount", rows.get(0).get("total"));
		for (UUID admin : jdbc.queryForList(STAFF_SQL, UUID.class)) {
			staff.notify(admin, StaffNotificationKind.BOOK_ORDER_NEW, payload, "/staff/bookstore/orders/" + orderId,
					"BOOK_ORDER_NEW:" + admin + ":" + orderId, StaffTasks.bookOrder(orderId));
		}
	}

	/** Tells the admins that a book's count fell to its low level or to zero; once per book per day. */
	@Transactional
	public void lowStock(UUID bookId, int left) {
		List<String> titles = jdbc.queryForList("select title from shop_books where id = ?", String.class, bookId);
		if (titles.isEmpty()) {
			return;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("bookTitle", StaffNotificationWriter.fitText(titles.get(0)));
		payload.put("count", left);
		long day = clock.instant().getEpochSecond() / 86_400;
		for (UUID admin : jdbc.queryForList(STAFF_SQL, UUID.class)) {
			staff.notify(admin, StaffNotificationKind.BOOK_STOCK_LOW, payload, "/staff/bookstore/stock",
					"BOOK_STOCK_LOW:" + admin + ":" + bookId + ":" + day, StaffTasks.bookStock(bookId));
		}
	}

}
