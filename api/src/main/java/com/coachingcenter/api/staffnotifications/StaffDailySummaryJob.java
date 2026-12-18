package com.coachingcenter.api.staffnotifications;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.finance.FinanceService;
import com.coachingcenter.api.finance.FinanceService.Summary;
import com.coachingcenter.api.finance.FinanceService.SourceTotal;

/**
 * Every morning at 09:00 Dhaka: yesterday's money and library figures for each Master Admin (docs/staff-library/PLAN.md 4.3).
 */
@Component
public class StaffDailySummaryJob {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	/** The source of offline book sales. Read by name: the finance source is added alongside this job, so it may be missing. */
	private static final String OFFLINE_BOOK_SALES = "OFFLINE_BOOK_SALES";

	private static final String MASTER_SQL = "select id from users where role = 'MASTER_ADMIN' "
			+ "and status = 'ACTIVE' and deleted_at is null order by id";

	private static final String BOOKS_PUBLISHED_SQL = "select count(*) from audit_log "
			+ "where action in ('SHOP_BOOK_PUBLISHED', 'SHOP_SET_PUBLISHED') and created_at >= ? and created_at < ?";

	private static final String RESTOCK_WAITING_SQL = "select count(*) from shop_stock_alerts a "
			+ "join shop_books b on b.id = a.book_id where a.notified_at is null and b.deleted_at is null";

	private final JdbcTemplate jdbc;

	private final StaffNotificationWriter writer;

	private final FinanceService finance;

	private final Clock clock;

	@Value("${app.exam-jobs.scheduled:true}")
	private boolean scheduled = true;

	public StaffDailySummaryJob(JdbcTemplate jdbc, StaffNotificationWriter writer, FinanceService finance, Clock clock) {
		this.jdbc = jdbc;
		this.writer = writer;
		this.finance = finance;
		this.clock = clock;
	}

	/** Sends yesterday's summary, as of 09:00 Dhaka. */
	@Scheduled(cron = "0 0 9 * * *", zone = "Asia/Dhaka")
	@Transactional
	public void daily() {
		if (scheduled) {
			run(LocalDate.now(clock.withZone(DHAKA)).minusDays(1));
		}
	}

	/** Sends the summary of one day; returns how many notifications were written. */
	@Transactional
	public int run(LocalDate day) {
		Summary summary = finance.summary(day.toString(), day.toString(), null, null);
		Map<String, SourceTotal> bySource = new HashMap<>();
		for (SourceTotal row : summary.sources()) {
			bySource.put(row.source(), row);
		}
		BigDecimal income = nonNull(summary.income());
		BigDecimal examSales = total(bySource, FinanceService.ONLINE_ORDERS);
		BigDecimal courseSales = total(bySource, FinanceService.COURSE_PAYMENTS);
		BigDecimal bookSales = total(bySource, FinanceService.BOOK_SALES);
		BigDecimal offlineBookSales = total(bySource, OFFLINE_BOOK_SALES);
		int offlineSaleCount = bySource.containsKey(OFFLINE_BOOK_SALES) ? bySource.get(OFFLINE_BOOK_SALES).count() : 0;
		BigDecimal refunds = total(bySource, FinanceService.COURSE_REFUNDS).add(total(bySource, FinanceService.BOOK_REFUNDS));

		Timestamp from = Timestamp.from(day.atStartOfDay(DHAKA).toInstant());
		Timestamp to = Timestamp.from(day.plusDays(1).atStartOfDay(DHAKA).toInstant());
		Long published = jdbc.queryForObject(BOOKS_PUBLISHED_SQL, Long.class, from, to);
		long booksPublished = published == null ? 0 : published;
		Long waiting = jdbc.queryForObject(RESTOCK_WAITING_SQL, Long.class);
		long restockWaiting = waiting == null ? 0 : waiting;

		if (income.signum() == 0 && refunds.signum() == 0 && booksPublished == 0) {
			return 0;
		}
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("date", day.toString());
		payload.put("income", income);
		payload.put("examSales", examSales);
		payload.put("courseSales", courseSales);
		payload.put("bookSales", bookSales);
		payload.put("offlineBookSales", offlineBookSales);
		payload.put("offlineSaleCount", offlineSaleCount);
		payload.put("refunds", refunds);
		payload.put("booksPublished", booksPublished);
		payload.put("restockWaiting", restockWaiting);

		int written = 0;
		List<UUID> masters = jdbc.queryForList(MASTER_SQL, UUID.class);
		for (UUID master : masters) {
			if (writer.notify(master, StaffNotificationKind.ACTIVITY_DAILY_SUMMARY, payload, "/staff/finance",
					"ACTIVITY_DAILY_SUMMARY:" + master + ":" + day)) {
				written++;
			}
		}
		return written;
	}

	/** A source's total, or zero when the source has no row for the day. */
	private static BigDecimal total(Map<String, SourceTotal> bySource, String source) {
		SourceTotal row = bySource.get(source);
		return row == null ? BigDecimal.ZERO : nonNull(row.total());
	}

	private static BigDecimal nonNull(BigDecimal value) {
		return value == null ? BigDecimal.ZERO : value;
	}

}
