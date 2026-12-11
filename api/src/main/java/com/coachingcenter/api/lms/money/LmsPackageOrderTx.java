package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;

import tools.jackson.databind.ObjectMapper;

/**
 * The writes of a course package order (docs/courses/course-packages-plan.md, section 4.3): making the order, and the paid step. The
 * package is always paid in full. The amount is split over the courses by their list prices when the order is made, the last course
 * taking what rounding leaves; the paid step makes one enrolment and one payment per course from that split. The paid step locks the
 * order row, so the IPN, the return and the recheck can come in any order and only the first one writes, as for course orders.
 */
@Service
class LmsPackageOrderTx {

	private static final Logger log = LoggerFactory.getLogger(LmsPackageOrderTx.class);

	private static final String ORDER_COLUMNS = """
			select id, tran_id, student_id, package_id, amount, list_price, discount_percent, parts::text as parts, status
			from lms_package_orders
			""";

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final LmsAfterCommit afterCommit;

	private final ObjectMapper json;

	private final Clock clock;

	LmsPackageOrderTx(JdbcTemplate jdbc, LmsDrafts drafts, LmsEnrolmentReader enrolments, LmsExamGrants examGrants,
			LmsNotices notices, LmsAfterCommit afterCommit, ObjectMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.examGrants = examGrants;
		this.notices = notices;
		this.afterCommit = afterCommit;
		this.json = json;
		this.clock = clock;
	}

	/**
	 * Makes the order under a lock on the student and package. Refused while the package is not on sale, while any course of it is not
	 * published, or while the student holds one of its courses (the message names that course). The student's open order for the
	 * package is cancelled first.
	 */
	@Transactional
	public Placed place(UUID studentId, UUID packageId) {
		jdbc.queryForObject("select pg_advisory_xact_lock(hashtextextended(?, 0))::text", String.class,
				studentId + ":package:" + packageId);
		List<Head> heads = jdbc.query("""
				select title_en, title_bn, price, discount_percent, discount_ends_at, status from lms_packages
				where id = ? and deleted_at is null
				""", (rs, rowNum) -> {
			Timestamp ends = rs.getTimestamp("discount_ends_at");
			return new Head(rs.getString("title_en"), rs.getString("title_bn"), rs.getBigDecimal("price"),
					(Integer) rs.getObject("discount_percent"), ends == null ? null : ends.toInstant(), rs.getString("status"));
		}, packageId);
		if (heads.isEmpty()) {
			throw notFound();
		}
		Head head = heads.get(0);
		if (!"PUBLISHED".equals(head.status())) {
			throw LmsErrors.refuse("notOnSale");
		}
		List<UUID> courseIds = jdbc.queryForList(
				"select course_id from lms_package_courses where package_id = ? order by position", UUID.class, packageId);
		if (courseIds.size() < 2) {
			throw LmsErrors.refuse("notOnSale");
		}
		List<BigDecimal> listPrices = new ArrayList<>();
		for (UUID courseId : courseIds) {
			String status = jdbc.queryForObject("select status from lms_courses where id = ?", String.class, courseId);
			if (!"PUBLISHED".equals(status)) {
				throw LmsErrors.refuse("notOnSale");
			}
			Optional<LmsEnrolmentReader.Enrolment> live = enrolments.liveOf(studentId, courseId);
			if (live.isPresent() && enrolments.standingOf(live.get()).status() != LmsEnrolmentStatus.ENDED) {
				throw LmsErrors.refuse("packageCourseOwned");
			}
			LmsCourseDraft draft = drafts.liveCourse(courseId);
			listPrices.add(draft.price() == null ? BigDecimal.ZERO : draft.price());
		}
		Instant now = clock.instant();
		Integer percent = LmsStanding.discountActive(head.discountPercent(), head.discountEndsAt(), now) ? head.discountPercent()
				: null;
		BigDecimal listPrice = head.price().setScale(2, RoundingMode.HALF_UP);
		BigDecimal amount = LmsStanding.discounted(head.price(), percent).setScale(2, RoundingMode.HALF_UP);
		List<Part> parts = split(courseIds, listPrices, amount);
		jdbc.update("""
				update lms_package_orders set status = 'CANCELLED', updated_at = now()
				where student_id = ? and package_id = ? and status = 'INITIATED'
				""", studentId, packageId);
		UUID id = UUID.randomUUID();
		String tranId = UUID.randomUUID().toString().replace("-", "").substring(0, 30);
		jdbc.update("""
				insert into lms_package_orders (id, student_id, package_id, amount, list_price, discount_percent, parts, currency,
				    method, tran_id, status)
				values (?, ?, ?, ?, ?, ?, cast(? as jsonb), 'BDT', 'SSLCOMMERZ', ?, 'INITIATED')
				""", id, studentId, packageId, amount, listPrice, percent, json.writeValueAsString(parts), tranId);
		return new Placed(id, tranId, amount, head.titleEn());
	}

	/**
	 * Splits the amount over the courses by list price, rounded to the taka-paisa; the last course takes the rest, so the parts add up
	 * to the amount exactly. Every part stays above zero.
	 */
	static List<Part> split(List<UUID> courseIds, List<BigDecimal> listPrices, BigDecimal amount) {
		BigDecimal worth = listPrices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
		List<Part> parts = new ArrayList<>();
		BigDecimal given = BigDecimal.ZERO;
		int count = courseIds.size();
		for (int i = 0; i < count; i++) {
			BigDecimal share;
			if (i == count - 1) {
				share = amount.subtract(given);
			}
			else if (worth.signum() > 0) {
				share = amount.multiply(listPrices.get(i)).divide(worth, 2, RoundingMode.DOWN);
			}
			else {
				share = amount.divide(BigDecimal.valueOf(count), 2, RoundingMode.DOWN);
			}
			if (share.signum() <= 0 && i < count - 1) {
				share = new BigDecimal("0.01");
			}
			given = given.add(share);
			parts.add(new Part(courseIds.get(i), listPrices.get(i).setScale(2, RoundingMode.HALF_UP), share));
		}
		return parts;
	}

	@Transactional(readOnly = true)
	public Optional<OrderRow> find(String tranId) {
		return rowFor(tranId, false);
	}

	/**
	 * The paid step. An order already paid is left alone. A valid payment for this order's tran id, currency and amount marks it paid
	 * and writes an enrolment and a payment per course; any other answer marks it FAILED. An unreachable gateway throws.
	 */
	@Transactional
	public void complete(String tranId, LiveExamPaymentGateway.Verification verification) {
		OrderRow order = rowFor(tranId, true).orElseThrow(LmsPackageOrderTx::notFound);
		if (LmsOrderTx.SUCCEEDED.equals(order.status())) {
			log.info("package payment already granted tranId={}", tranId);
			return;
		}
		if (verification.outcome() == LiveExamPaymentGateway.Verification.Outcome.UNREACHABLE) {
			throw unavailable();
		}
		if (!matches(order, verification)) {
			jdbc.update("update lms_package_orders set status = 'FAILED', updated_at = now() where id = ?", order.id());
			log.info("package payment rejected tranId={}", tranId);
			return;
		}
		Instant now = clock.instant();
		LocalDate today = LmsStanding.dhakaToday(clock);
		jdbc.update("update lms_package_orders set status = 'SUCCEEDED', val_id = ?, updated_at = now() where id = ?",
				verification.valId(), order.id());
		List<UUID> created = new ArrayList<>();
		List<UUID> paymentIds = new ArrayList<>();
		for (Part part : parts(order)) {
			Optional<LmsEnrolmentReader.Enrolment> live = enrolments.liveOf(order.studentId(), part.courseId());
			if (live.isPresent() && enrolments.standingOf(live.get()).status() == LmsEnrolmentStatus.ENDED) {
				jdbc.update("update lms_enrolments set revoked_at = ?, revoke_reason = ?, updated_at = now() where id = ?",
						Timestamp.from(now), LmsOrderTx.SUPERSEDED_REASON, live.get().id());
				live = Optional.empty();
			}
			UUID enrolmentId;
			if (live.isPresent()) {
				// The student bought this course on its own after the order was made: the share goes to that enrolment.
				enrolmentId = live.get().id();
				log.info("package payment attached to a live enrolment tranId={} course={}", tranId, part.courseId());
			}
			else {
				enrolmentId = createEnrolment(order, part, today, now);
				created.add(enrolmentId);
				examGrants.grantForEnrolment(enrolmentId);
			}
			if (part.amount().signum() > 0) {
				paymentIds.add(insertPayment(order, enrolmentId, part.amount(), today, now));
			}
			examGrants.sync(enrolmentId);
		}
		afterCommit.run(() -> {
			created.forEach(notices::enrolled);
			paymentIds.forEach(notices::paymentReceived);
		});
		log.info("package payment granted tranId={} enrolments={}", tranId, created.size());
	}

	/** Marks an order FAILED or CANCELLED, unless it is paid. */
	@Transactional
	public void mark(String tranId, String status) {
		jdbc.update("update lms_package_orders set status = ?, updated_at = now() where tran_id = ? and status <> 'SUCCEEDED'",
				status, tranId);
	}

	private UUID createEnrolment(OrderRow order, Part part, LocalDate today, Instant now) {
		LmsAccessRule rule = drafts.liveCourse(part.courseId()).access();
		LocalDate end = LmsStanding.accessEndDay(rule, today);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_enrolments (id, course_id, student_id, source, plan, list_price, discount_percent, agreed_total,
				    started_at, access_ends_at, package_order_id, created_by)
				values (?, ?, ?, 'PACKAGE', 'FULL', ?, null, ?, ?, ?, ?, ?)
				""", id, part.courseId(), order.studentId(), part.listPrice(), part.amount(), Timestamp.from(now),
				end == null ? null : Timestamp.from(LmsStanding.endOfDhakaDay(end)), order.id(), order.studentId());
		if (part.amount().signum() > 0) {
			jdbc.update("insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, 1, ?, ?)",
					UUID.randomUUID(), id, part.amount(), today);
		}
		return id;
	}

	private UUID insertPayment(OrderRow order, UUID enrolmentId, BigDecimal amount, LocalDate today, Instant now) {
		UUID id = UUID.randomUUID();
		Long number = jdbc.queryForObject("select nextval('lms_receipt_seq')", Long.class);
		String receipt = "CR-" + LmsStanding.dhakaDay(now).getYear() + "-"
				+ String.format(Locale.ROOT, "%06d", number == null ? 0L : number);
		jdbc.update("""
				insert into lms_payments (id, enrolment_id, package_order_id, amount, method, reference, paid_on, receipt_no, refund,
				    review_status)
				values (?, ?, ?, ?, 'SSLCOMMERZ', ?, ?, ?, false, 'NONE')
				""", id, enrolmentId, order.id(), amount, order.tranId(), today, receipt);
		return id;
	}

	private List<Part> parts(OrderRow order) {
		return List.of(json.readValue(order.parts(), Part[].class));
	}

	private Optional<OrderRow> rowFor(String tranId, boolean lock) {
		List<OrderRow> rows = jdbc.query(ORDER_COLUMNS + " where tran_id = ?" + (lock ? " for update" : ""),
				(rs, rowNum) -> new OrderRow(rs.getObject("id", UUID.class), rs.getString("tran_id"),
						rs.getObject("student_id", UUID.class), rs.getObject("package_id", UUID.class), rs.getBigDecimal("amount"),
						rs.getBigDecimal("list_price"), (Integer) rs.getObject("discount_percent"), rs.getString("parts"),
						rs.getString("status")),
				tranId);
		return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
	}

	private static boolean matches(OrderRow order, LiveExamPaymentGateway.Verification verification) {
		if (verification.outcome() != LiveExamPaymentGateway.Verification.Outcome.VALID) {
			return false;
		}
		if (verification.tranId() == null || !verification.tranId().equals(order.tranId())) {
			return false;
		}
		String currency = verification.currency() == null ? null : verification.currency().trim();
		if (!LmsOrderTx.BDT.equals(currency)) {
			return false;
		}
		return verification.amount() != null && verification.amount().compareTo(order.amount()) == 0;
	}

	static ApiException notFound() {
		return LmsOrderQuote.notFound();
	}

	static ApiException unavailable() {
		return new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
				"The payment gateway is unavailable.");
	}

	/** A course's share of a package order. */
	record Part(UUID courseId, BigDecimal listPrice, BigDecimal amount) {
	}

	record Placed(UUID orderId, String tranId, BigDecimal amount, String titleEn) {
	}

	record OrderRow(UUID id, String tranId, UUID studentId, UUID packageId, BigDecimal amount, BigDecimal listPrice,
			Integer discountPercent, String parts, String status) {
	}

	private record Head(String titleEn, String titleBn, BigDecimal price, Integer discountPercent, Instant discountEndsAt,
			String status) {
	}

}
