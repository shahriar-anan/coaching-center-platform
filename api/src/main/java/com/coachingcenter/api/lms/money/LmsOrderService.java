package com.coachingcenter.api.lms.money;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import com.coachingcenter.api.auth.StudentPhoneGuard;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.offline.OfflineAdmissionGate;
import com.coachingcenter.api.users.StudentProfile;
import com.coachingcenter.api.users.StudentProfileRepository;
import com.coachingcenter.api.users.User;
import com.coachingcenter.api.users.UserRepository;

/**
 * Course orders (plan section 7): the student buys, pays at SSLCommerz, and the payment makes the enrolment. The callbacks (return and
 * IPN) and the result page all end in the same paid step, so whichever comes first does the work and the rest see it done.
 */
@Service
public class LmsOrderService {

	private static final Logger log = LoggerFactory.getLogger(LmsOrderService.class);

	/** The callback route of course orders; the gateway appends the tran id, then {@code /return} or {@code /ipn}. */
	public static final String CALLBACK_PATH = "/api/v1/course-orders";

	/** The product category the gateway files a course payment under. */
	static final String PRODUCT_CATEGORY = "course";

	private final LmsOrderTx tx;

	private final JdbcTemplate jdbc;

	private final ObjectProvider<LiveExamPaymentGateway> gateways;

	private final StudentPhoneGuard phones;

	private final UserRepository users;

	private final StudentProfileRepository profiles;

	private final OfflineAdmissionGate admission;

	public LmsOrderService(LmsOrderTx tx, JdbcTemplate jdbc, ObjectProvider<LiveExamPaymentGateway> gateways,
			StudentPhoneGuard phones, UserRepository users, StudentProfileRepository profiles, OfflineAdmissionGate admission) {
		this.tx = tx;
		this.jdbc = jdbc;
		this.gateways = gateways;
		this.phones = phones;
		this.users = users;
		this.profiles = profiles;
		this.admission = admission;
	}

	/** Makes an order at the amount the rules give today, and starts the SSLCommerz session for it. */
	public LmsOrderStarted initiate(UUID studentId, LmsOrderRequest request) {
		admission.requireNotPending(studentId);
		if (gateways.getIfAvailable() == null) {
			throw unavailable();
		}
		// The mobile number the gateway needs: the account's own, or the one typed on the payment sheet (saved to the account).
		String phone = phones.phoneForPayment(studentId, request.phone());
		LmsOrderTx.Placed placed = tx.place(studentId, request);
		return checkout(placed, studentId, phone);
	}

	/** The browser's return from SSLCommerz. Without a validation id it asks SSLCommerz what happened to the order. */
	public LmsOrderResult returned(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		if (valId == null || valId.isBlank()) {
			return lookupReturn(tranId);
		}
		return grantOrLeavePending(tranId, valId);
	}

	/** SSLCommerz's server call. A gateway that cannot be reached is answered with 503, so SSLCommerz sends it again. */
	public LmsOrderResult ipn(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		return grant(tranId, valId);
	}

	/** The student's own order. While it is still INITIATED, SSLCommerz is asked again, as for exam orders. */
	public LmsOrderResult get(String tranId, UUID studentId) {
		LmsOrderTx.OrderRow order = tx.find(tranId).orElseThrow(LmsOrderQuote::notFound);
		if (!order.studentId().equals(studentId)) {
			throw LmsOrderQuote.notFound();
		}
		if (LmsOrderTx.INITIATED.equals(order.status())) {
			return lookupReturn(tranId);
		}
		return view(order);
	}

	private LmsOrderStarted checkout(LmsOrderTx.Placed placed, UUID studentId, String phone) {
		User user = users.findById(studentId).orElseThrow(LmsOrderQuote::notFound);
		StudentProfile profile = profiles.findById(studentId).orElse(null);
		String name = profile == null || profile.getFullName().isBlank() ? "Student" : profile.getFullName();
		BigDecimal amount = placed.quote().amount();
		String redirect = gateway().start(new LiveExamPaymentGateway.Checkout(placed.tranId(), amount, LmsOrderTx.BDT,
				placed.quote().titleEn(), name, user.getEmail() == null ? "" : user.getEmail(), phone, CALLBACK_PATH,
				PRODUCT_CATEGORY)).redirectUrl();
		return new LmsOrderStarted(placed.orderId(), placed.tranId(), amount, redirect);
	}

	private LmsOrderResult lookupReturn(String tranId) {
		LmsOrderTx.OrderRow existing = tx.find(tranId).orElseThrow(LmsOrderQuote::notFound);
		LiveExamPaymentGateway.Lookup lookup;
		try {
			lookup = gateway().lookup(existing.tranId(), existing.amount(), LmsOrderTx.BDT);
		}
		catch (RuntimeException exception) {
			log.warn("sslcommerz query unreachable course tranId={} error={}", tranId, exception.getClass().getSimpleName());
			return view(existing);
		}
		return switch (lookup.kind()) {
			case PAID -> grantOrLeavePending(tranId, lookup.valId());
			case FAILED -> markAndView(tranId, "FAILED");
			case CANCELLED -> markAndView(tranId, "CANCELLED");
			case NONE, UNREACHABLE -> view(existing);
		};
	}

	private LmsOrderResult markAndView(String tranId, String status) {
		tx.mark(tranId, status);
		return view(tx.find(tranId).orElseThrow(LmsOrderQuote::notFound));
	}

	private LmsOrderResult grantOrLeavePending(String tranId, String valId) {
		try {
			return grant(tranId, valId);
		}
		catch (ApiException exception) {
			if (exception.code() != ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE) {
				throw exception;
			}
			log.warn("sslcommerz return left course order pending tranId={}", tranId);
			return view(tx.find(tranId).orElseThrow(LmsOrderQuote::notFound));
		}
	}

	private LmsOrderResult grant(String tranId, String valId) {
		LmsOrderTx.OrderRow existing = tx.find(tranId).orElseThrow(LmsOrderQuote::notFound);
		if (LmsOrderTx.SUCCEEDED.equals(existing.status())) {
			log.info("course payment already granted tranId={}", tranId);
			return view(existing);
		}
		LiveExamPaymentGateway.Verification verification = gateway().verify(tranId, valId, existing.amount(), LmsOrderTx.BDT);
		tx.complete(tranId, verification);
		return view(tx.find(tranId).orElseThrow(LmsOrderQuote::notFound));
	}

	private LmsOrderResult view(LmsOrderTx.OrderRow order) {
		String titleEn = jdbc.queryForObject("select title_en from lms_courses where id = ?", String.class, order.courseId());
		String titleBn = jdbc.queryForObject("select title_bn from lms_courses where id = ?", String.class, order.courseId());
		List<String> receipts = jdbc.query("select receipt_no from lms_payments where order_id = ? order by created_at limit 1",
				(rs, rowNum) -> rs.getString(1), order.id());
		return new LmsOrderResult(order.tranId(), order.status(), order.amount(), order.courseId(), titleEn, titleBn,
				order.purpose(), receipts.isEmpty() ? null : receipts.get(0));
	}

	private LiveExamPaymentGateway gateway() {
		LiveExamPaymentGateway gateway = gateways.getIfAvailable();
		if (gateway == null) {
			throw unavailable();
		}
		return gateway;
	}

	private static ApiException unavailable() {
		return new ApiException(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE,
				"The payment gateway is unavailable.");
	}

	private static void rejectTranMismatch(String pathTranId, String bodyTranId) {
		if (bodyTranId != null && !bodyTranId.isBlank() && !bodyTranId.equals(pathTranId)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
	}

}
