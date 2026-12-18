package com.coachingcenter.api.shop;

import java.math.BigDecimal;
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

	private static final String MASTER_SQL = "select id from users where role = 'MASTER_ADMIN' "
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

	/** Tells the admins that a paid book order needs a refund by hand. */
	@Transactional
	public void refundDue(UUID orderId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select order_code, paid from shop_orders where id = ?", orderId);
		if (rows.isEmpty()) {
			return;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("orderNo", rows.get(0).get("order_code"));
		payload.put("amount", rows.get(0).get("paid"));
		for (UUID admin : jdbc.queryForList(STAFF_SQL, UUID.class)) {
			staff.notify(admin, StaffNotificationKind.BOOK_REFUND_DUE, payload, "/staff/bookstore/orders/" + orderId,
					"BOOK_REFUND_DUE:" + admin + ":" + orderId + ":" + clock.instant().toEpochMilli(),
					StaffTasks.bookRefund(orderId));
		}
	}

	/** Tells the admins that a book review waits for approval; one open task per review. */
	@Transactional
	public void reviewWaiting(UUID reviewId) {
		List<Map<String, Object>> rows = jdbc.queryForList(
				"select r.rating, b.title from shop_reviews r join shop_books b on b.id = r.book_id where r.id = ? and r.status = 'PENDING'",
				reviewId);
		if (rows.isEmpty()) {
			return;
		}
		Long open = jdbc.queryForObject("select count(*) from staff_notifications where task_key = ? and done_at is null", Long.class,
				StaffTasks.bookReview(reviewId));
		if (open != null && open > 0) {
			return;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("bookTitle", StaffNotificationWriter.fitText((String) rows.get(0).get("title")));
		payload.put("rating", rows.get(0).get("rating"));
		for (UUID admin : jdbc.queryForList(STAFF_SQL, UUID.class)) {
			staff.notify(admin, StaffNotificationKind.BOOK_REVIEW_WAITING, payload, "/staff/bookstore/reviews",
					"BOOK_REVIEW_WAITING:" + admin + ":" + reviewId + ":" + clock.instant().toEpochMilli(),
					StaffTasks.bookReview(reviewId));
		}
	}

	/** Tells the other Master Admins that a staff member recorded a book refund. */
	@Transactional
	public void refundRecorded(UUID orderId, BigDecimal amount, UUID actorId) {
		List<String> codes = jdbc.queryForList("select order_code from shop_orders where id = ?", String.class, orderId);
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("orderNo", codes.isEmpty() ? null : codes.get(0));
		payload.put("amount", amount);
		activity(StaffNotificationKind.ACTIVITY_BOOK_REFUND, payload, "/staff/bookstore/orders/" + orderId, actorId);
	}

	/** Tells the other Master Admins that a staff member voided an offline book sale. */
	@Transactional
	public void offlineSaleVoided(UUID saleId, UUID actorId) {
		List<Map<String, Object>> rows = jdbc.queryForList("select sale_code, total, void_reason from shop_offline_sales where id = ?", saleId);
		if (rows.isEmpty()) {
			return;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("saleCode", rows.get(0).get("sale_code"));
		payload.put("amount", rows.get(0).get("total"));
		payload.put("reason", StaffNotificationWriter.fitText((String) rows.get(0).get("void_reason")));
		activity(StaffNotificationKind.ACTIVITY_OFFLINE_SALE_VOIDED, payload, "/staff/bookstore/offline-sales/" + saleId, actorId);
	}

	/** Tells the other Master Admins that a staff member changed the prices of a published book. */
	@Transactional
	public void bookPrice(UUID bookId, String title, BigDecimal previousListPrice, BigDecimal listPrice, BigDecimal previousSalePrice,
			BigDecimal salePrice, BigDecimal previousStudentPrice, BigDecimal studentPrice, UUID actorId) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("title", StaffNotificationWriter.fitText(title));
		payload.put("previousListPrice", previousListPrice);
		payload.put("listPrice", listPrice);
		payload.put("previousSalePrice", previousSalePrice);
		payload.put("salePrice", salePrice);
		payload.put("previousStudentPrice", previousStudentPrice);
		payload.put("studentPrice", studentPrice);
		activity(StaffNotificationKind.ACTIVITY_BOOK_PRICE, payload, "/staff/bookstore/books/" + bookId, actorId);
	}

	/** Tells the other Master Admins that a staff member changed the price of a published set. */
	@Transactional
	public void setPrice(UUID setId, String title, BigDecimal previousPrice, BigDecimal price, UUID actorId) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("title", StaffNotificationWriter.fitText(title));
		payload.put("previousPrice", previousPrice);
		payload.put("price", price);
		activity(StaffNotificationKind.ACTIVITY_SET_PRICE, payload, "/staff/bookstore/sets/" + setId, actorId);
	}

	/** Tells the other Master Admins that a staff member put books on sale (a percent) or ended a sale (no percent). */
	@Transactional
	public void bulkPrice(int count, Integer percent, UUID actorId) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("count", count);
		payload.put("percent", percent);
		activity(StaffNotificationKind.ACTIVITY_BULK_PRICE, payload, "/staff/bookstore/books", actorId);
	}

	/** Tells the other Master Admins that a staff member created or changed a discount; change is CREATED or UPDATED. */
	@Transactional
	public void discount(String title, String change, UUID actorId) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("title", StaffNotificationWriter.fitText(title));
		payload.put("change", change);
		activity(StaffNotificationKind.ACTIVITY_DISCOUNT, payload, "/staff/bookstore/discounts", actorId);
	}

	/** Tells the other Master Admins that a staff member changed the store settings, a courier or a COD block; what names which. */
	@Transactional
	public void shopSettings(String what, UUID actorId) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("personName", personName(actorId));
		payload.put("what", what);
		activity(StaffNotificationKind.ACTIVITY_SHOP_SETTINGS, payload, "/staff/bookstore/settings", actorId);
	}

	/** Tells every Master Admin except the one who acted. */
	private void activity(StaffNotificationKind kind, Map<String, Object> payload, String link, UUID actorId) {
		for (UUID master : jdbc.queryForList(MASTER_SQL, UUID.class)) {
			if (master.equals(actorId)) {
				continue;
			}
			staff.notify(master, kind, payload, link, kind.name() + ":" + master + ":" + UUID.randomUUID());
		}
	}

	/** The staff member's name for a notice, or "Staff" when there is none. */
	private String personName(UUID actorId) {
		List<String> names = jdbc.queryForList("select full_name from admin_profiles where user_id = ?", String.class, actorId);
		return names.isEmpty() || names.get(0) == null ? "Staff" : StaffNotificationWriter.fitText(names.get(0));
	}

}
