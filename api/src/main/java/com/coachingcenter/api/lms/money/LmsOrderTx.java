package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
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
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentReader;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsStanding;

import tools.jackson.databind.ObjectMapper;

/**
 * The writes of a course order, each in its own transaction: making the order, and the paid step that makes the enrolment and the
 * payment. The paid step locks the order row, so the IPN, the return and the recheck can come in any order and only the first one
 * writes (plan section 7, as the exam orders).
 */
@Service
class LmsOrderTx {

	private static final Logger log = LoggerFactory.getLogger(LmsOrderTx.class);

	static final String BDT = "BDT";

	static final String INITIATED = "INITIATED";

	static final String SUCCEEDED = "SUCCEEDED";

	/** Why an enrolment that has run out is ended early when the student buys the course again. */
	static final String SUPERSEDED_REASON = "Replaced by a new purchase";

	private static final String ORDER_COLUMNS = """
			select id, tran_id, student_id, course_id, enrolment_id, purpose, option_id, amount, list_price, discount_percent,
			       parts::text as parts, status
			from lms_orders
			""";

	private final JdbcTemplate jdbc;

	private final LmsOrderQuote quotes;

	private final LmsDrafts drafts;

	private final LmsEnrolmentReader enrolments;

	private final LmsExamGrants examGrants;

	private final LmsNotices notices;

	private final LmsAfterCommit afterCommit;

	private final ObjectMapper json;

	private final Clock clock;

	LmsOrderTx(JdbcTemplate jdbc, LmsOrderQuote quotes, LmsDrafts drafts, LmsEnrolmentReader enrolments,
			LmsExamGrants examGrants, LmsNotices notices, LmsAfterCommit afterCommit, ObjectMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.quotes = quotes;
		this.drafts = drafts;
		this.enrolments = enrolments;
		this.examGrants = examGrants;
		this.notices = notices;
		this.afterCommit = afterCommit;
		this.json = json;
		this.clock = clock;
	}

	/**
	 * Makes the order. The quote is worked out under a lock on the student and course, the student's open order for the course is
	 * cancelled, and the new one is written as INITIATED with its amount fixed.
	 */
	@Transactional
	public Placed place(UUID studentId, LmsOrderRequest request) {
		jdbc.queryForObject("select pg_advisory_xact_lock(hashtextextended(?, 0))::text", String.class,
				studentId + ":" + request.courseId());
		LmsOrderQuote.Quote quote = quotes.quote(studentId, request, LmsStanding.dhakaToday(clock), clock.instant());
		jdbc.update("""
				update lms_orders set status = 'CANCELLED', updated_at = now()
				where student_id = ? and course_id = ? and status = 'INITIATED'
				""", studentId, quote.courseId());
		UUID id = UUID.randomUUID();
		String tranId = tranId();
		jdbc.update("""
				insert into lms_orders (id, student_id, course_id, enrolment_id, purpose, option_id, amount, list_price, currency,
				    method, tran_id, status, parts, discount_percent)
				values (?, ?, ?, ?, ?, ?, ?, ?, 'BDT', 'SSLCOMMERZ', ?, 'INITIATED', cast(? as jsonb), ?)
				""", id, studentId, quote.courseId(), quote.enrolmentId(), quote.purpose(), quote.optionId(), quote.amount(),
				quote.listPrice(), tranId, partsJson(quote.parts()), quote.discountPercent());
		return new Placed(id, tranId, quote);
	}

	/** The order by its tran id, or empty. */
	@Transactional(readOnly = true)
	public Optional<OrderRow> find(String tranId) {
		return rowFor(tranId, false);
	}

	/**
	 * The paid step. An order already paid is left alone, so a replay adds nothing. Otherwise the gateway's answer decides: a valid
	 * payment for this order's tran id, currency and amount makes the order paid and writes the enrolment and the payment; any other
	 * answer marks the order FAILED. An unreachable gateway throws, and nothing is written.
	 */
	@Transactional
	public void complete(String tranId, LiveExamPaymentGateway.Verification verification) {
		OrderRow order = rowFor(tranId, true).orElseThrow(LmsOrderTx::notFound);
		if (SUCCEEDED.equals(order.status())) {
			log.info("course payment already granted tranId={}", tranId);
			return;
		}
		if (verification.outcome() == LiveExamPaymentGateway.Verification.Outcome.UNREACHABLE) {
			throw unavailable();
		}
		if (!matches(order, verification)) {
			jdbc.update("update lms_orders set status = 'FAILED', updated_at = now() where id = ?", order.id());
			log.info("course payment rejected tranId={}", tranId);
			return;
		}
		Instant now = clock.instant();
		LocalDate today = LmsStanding.dhakaToday(clock);
		jdbc.update("update lms_orders set status = 'SUCCEEDED', val_id = ?, updated_at = now() where id = ?",
				verification.valId(), order.id());
		boolean firstOrder = order.enrolmentId() == null;
		UUID enrolmentId = order.enrolmentId();
		boolean created = false;
		if (firstOrder) {
			Optional<LmsEnrolmentReader.Enrolment> live = enrolments.liveOf(order.studentId(), order.courseId());
			if (live.isPresent() && enrolments.standingOf(live.get()).status() == LmsEnrolmentStatus.ENDED) {
				supersede(live.get().id(), now);
				live = Optional.empty();
			}
			if (live.isPresent()) {
				// A second paid order for a course the student already holds: the payment goes to that enrolment.
				enrolmentId = live.get().id();
				log.info("course payment attached to a live enrolment tranId={}", tranId);
			}
			else {
				enrolmentId = createEnrolment(order, today, now);
				created = true;
			}
			jdbc.update("update lms_orders set enrolment_id = ? where id = ?", enrolmentId, order.id());
		}
		UUID paymentId = insertPayment(order, enrolmentId, today, now);
		if (firstOrder) {
			examGrants.grantForEnrolment(enrolmentId);
		}
		examGrants.sync(enrolmentId);
		UUID enrolled = created ? enrolmentId : null;
		afterCommit.run(() -> {
			if (enrolled != null) {
				notices.enrolled(enrolled);
			}
			notices.paymentReceived(paymentId);
		});
		log.info("course payment granted tranId={} enrolment={}", tranId, enrolmentId);
	}

	/** Marks an order FAILED or CANCELLED, unless it is paid: a later answer never unpays an order. */
	@Transactional
	public void mark(String tranId, String status) {
		jdbc.update("update lms_orders set status = ?, updated_at = now() where tran_id = ? and status <> 'SUCCEEDED'",
				status, tranId);
	}

	private Optional<OrderRow> rowFor(String tranId, boolean lock) {
		List<OrderRow> rows = jdbc.query(ORDER_COLUMNS + " where tran_id = ?" + (lock ? " for update" : ""),
				(rs, rowNum) -> new OrderRow(rs.getObject("id", UUID.class), rs.getString("tran_id"),
						rs.getObject("student_id", UUID.class), rs.getObject("course_id", UUID.class),
						rs.getObject("enrolment_id", UUID.class), rs.getString("purpose"), rs.getObject("option_id", UUID.class),
						rs.getBigDecimal("amount"), rs.getBigDecimal("list_price"),
						rs.getObject("discount_percent") == null ? null : rs.getInt("discount_percent"), rs.getString("parts"),
						rs.getString("status")),
				tranId);
		return rows.isEmpty() ? Optional.empty() : Optional.of(rows.get(0));
	}

	/** The enrolment a first paid order makes: its parts as quoted, and its access end from the course's rule, counted from today. */
	private UUID createEnrolment(OrderRow order, LocalDate today, Instant now) {
		List<LmsStanding.Part> parts = storedParts(order, today);
		BigDecimal agreed = parts.stream().map(LmsStanding.Part::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
		LmsAccessRule rule = drafts.liveCourse(order.courseId()).access();
		LocalDate end = LmsStanding.accessEndDay(rule, today);
		String plan = LmsOrderRequest.INSTALMENT.equals(order.purpose()) ? "INSTALMENT" : "FULL";
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_enrolments (id, course_id, student_id, source, plan, option_id, list_price, discount_percent,
				    agreed_total, started_at, access_ends_at, created_by)
				values (?, ?, ?, 'ORDER', ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, order.courseId(), order.studentId(), plan, order.optionId(), order.listPrice(), order.discountPercent(),
				agreed, Timestamp.from(now), end == null ? null : Timestamp.from(LmsStanding.endOfDhakaDay(end)),
				order.studentId());
		for (LmsStanding.Part part : parts) {
			jdbc.update("insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, ?, ?, ?)",
					UUID.randomUUID(), id, part.seq(), part.amount(), part.dueOn());
		}
		return id;
	}

	/** The parts the order quoted. A first order always has them; without them, the whole amount is one part due today. */
	private List<LmsStanding.Part> storedParts(OrderRow order, LocalDate today) {
		if (order.parts() == null || order.parts().isBlank()) {
			return List.of(new LmsStanding.Part(1, order.amount(), today));
		}
		return List.of(json.readValue(order.parts(), LmsStanding.Part[].class));
	}

	/** Ends an enrolment that has run out, so the student may buy the course again (one live enrolment per student and course). */
	private void supersede(UUID enrolmentId, Instant now) {
		jdbc.update("update lms_enrolments set revoked_at = ?, revoke_reason = ?, updated_at = now() where id = ?",
				Timestamp.from(now), SUPERSEDED_REASON, enrolmentId);
	}

	private UUID insertPayment(OrderRow order, UUID enrolmentId, LocalDate today, Instant now) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into lms_payments (id, enrolment_id, order_id, amount, method, reference, paid_on, receipt_no, refund, review_status)
				values (?, ?, ?, ?, 'SSLCOMMERZ', ?, ?, ?, false, 'NONE')
				""", id, enrolmentId, order.id(), order.amount(), order.tranId(), today, receiptNo(now));
		return id;
	}

	/** A receipt number, CR-year-number: the year of the payment in Dhaka time, and a number from the sequence (unique). */
	private String receiptNo(Instant now) {
		Long number = jdbc.queryForObject("select nextval('lms_receipt_seq')", Long.class);
		int year = LmsStanding.dhakaDay(now).getYear();
		return "CR-" + year + "-" + String.format(Locale.ROOT, "%06d", number == null ? 0L : number);
	}

	private String partsJson(List<LmsStanding.Part> parts) {
		return parts == null ? null : json.writeValueAsString(parts);
	}

	private static boolean matches(OrderRow order, LiveExamPaymentGateway.Verification verification) {
		if (verification.outcome() != LiveExamPaymentGateway.Verification.Outcome.VALID) {
			return false;
		}
		if (verification.tranId() == null || !verification.tranId().equals(order.tranId())) {
			return false;
		}
		String currency = verification.currency() == null ? null : verification.currency().trim();
		if (!BDT.equals(currency)) {
			return false;
		}
		return verification.amount() != null && verification.amount().compareTo(order.amount()) == 0;
	}

	private static String tranId() {
		return UUID.randomUUID().toString().replace("-", "").substring(0, 30);
	}

	static ApiException notFound() {
		return LmsOrderQuote.notFound();
	}

	private static ApiException unavailable() {
		return new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
				"The payment gateway is unavailable.");
	}

	/** An order made, with the quote it was made from. */
	record Placed(UUID orderId, String tranId, LmsOrderQuote.Quote quote) {
	}

	/** An order row as the payment steps read it. {@code parts} is the quoted parts as JSON, or null for a later part. */
	record OrderRow(UUID id, String tranId, UUID studentId, UUID courseId, UUID enrolmentId, String purpose, UUID optionId,
			BigDecimal amount, BigDecimal listPrice, Integer discountPercent, String parts, String status) {
	}

}
