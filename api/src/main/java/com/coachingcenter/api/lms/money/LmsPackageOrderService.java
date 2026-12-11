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
 * Course package orders: the student pays the whole package at SSLCommerz, and the payment makes an enrolment in every course of it.
 * The callbacks and the result page all end in the same paid step, as for course orders.
 */
@Service
public class LmsPackageOrderService {

	private static final Logger log = LoggerFactory.getLogger(LmsPackageOrderService.class);

	/** The callback route of package orders; the gateway appends the tran id, then {@code /return} or {@code /ipn}. */
	public static final String CALLBACK_PATH = "/api/v1/course-package-orders";

	private final LmsPackageOrderTx tx;

	private final JdbcTemplate jdbc;

	private final ObjectProvider<LiveExamPaymentGateway> gateways;

	private final StudentPhoneGuard phones;

	private final UserRepository users;

	private final StudentProfileRepository profiles;

	private final OfflineAdmissionGate admission;

	public LmsPackageOrderService(LmsPackageOrderTx tx, JdbcTemplate jdbc, ObjectProvider<LiveExamPaymentGateway> gateways,
			StudentPhoneGuard phones, UserRepository users, StudentProfileRepository profiles, OfflineAdmissionGate admission) {
		this.tx = tx;
		this.jdbc = jdbc;
		this.gateways = gateways;
		this.phones = phones;
		this.users = users;
		this.profiles = profiles;
		this.admission = admission;
	}

	public LmsOrderStarted initiate(UUID studentId, UUID packageId, String typedPhone) {
		admission.requireNotPending(studentId);
		if (gateways.getIfAvailable() == null) {
			throw LmsPackageOrderTx.unavailable();
		}
		String phone = phones.phoneForPayment(studentId, typedPhone);
		LmsPackageOrderTx.Placed placed = tx.place(studentId, packageId);
		User user = users.findById(studentId).orElseThrow(LmsPackageOrderTx::notFound);
		StudentProfile profile = profiles.findById(studentId).orElse(null);
		String name = profile == null || profile.getFullName().isBlank() ? "Student" : profile.getFullName();
		String redirect = gateway().start(new LiveExamPaymentGateway.Checkout(placed.tranId(), placed.amount(), LmsOrderTx.BDT,
				placed.titleEn(), name, user.getEmail() == null ? "" : user.getEmail(), phone, CALLBACK_PATH,
				LmsOrderService.PRODUCT_CATEGORY)).redirectUrl();
		return new LmsOrderStarted(placed.orderId(), placed.tranId(), placed.amount(), redirect);
	}

	public Result returned(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		if (valId == null || valId.isBlank()) {
			return lookupReturn(tranId);
		}
		return grantOrLeavePending(tranId, valId);
	}

	public Result ipn(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		return grant(tranId, valId);
	}

	/** The student's own order. While it is still INITIATED, SSLCommerz is asked again. */
	public Result get(String tranId, UUID studentId) {
		LmsPackageOrderTx.OrderRow order = tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound);
		if (!order.studentId().equals(studentId)) {
			throw LmsPackageOrderTx.notFound();
		}
		if (LmsOrderTx.INITIATED.equals(order.status())) {
			return lookupReturn(tranId);
		}
		return view(order);
	}

	private Result lookupReturn(String tranId) {
		LmsPackageOrderTx.OrderRow existing = tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound);
		LiveExamPaymentGateway.Lookup lookup;
		try {
			lookup = gateway().lookup(existing.tranId(), existing.amount(), LmsOrderTx.BDT);
		}
		catch (RuntimeException exception) {
			log.warn("sslcommerz query unreachable package tranId={} error={}", tranId, exception.getClass().getSimpleName());
			return view(existing);
		}
		return switch (lookup.kind()) {
			case PAID -> grantOrLeavePending(tranId, lookup.valId());
			case FAILED -> markAndView(tranId, "FAILED");
			case CANCELLED -> markAndView(tranId, "CANCELLED");
			case NONE, UNREACHABLE -> view(existing);
		};
	}

	private Result markAndView(String tranId, String status) {
		tx.mark(tranId, status);
		return view(tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound));
	}

	private Result grantOrLeavePending(String tranId, String valId) {
		try {
			return grant(tranId, valId);
		}
		catch (ApiException exception) {
			if (exception.code() != ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE) {
				throw exception;
			}
			log.warn("sslcommerz return left package order pending tranId={}", tranId);
			return view(tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound));
		}
	}

	private Result grant(String tranId, String valId) {
		LmsPackageOrderTx.OrderRow existing = tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound);
		if (LmsOrderTx.SUCCEEDED.equals(existing.status())) {
			return view(existing);
		}
		LiveExamPaymentGateway.Verification verification = gateway().verify(tranId, valId, existing.amount(), LmsOrderTx.BDT);
		tx.complete(tranId, verification);
		return view(tx.find(tranId).orElseThrow(LmsPackageOrderTx::notFound));
	}

	private Result view(LmsPackageOrderTx.OrderRow order) {
		String[] titles = jdbc.queryForObject("select title_en, title_bn from lms_packages where id = ?",
				(rs, rowNum) -> new String[] { rs.getString(1), rs.getString(2) }, order.packageId());
		List<Line> lines = jdbc.query("""
				select c.id, c.title_en, c.title_bn, p.amount, p.receipt_no
				from lms_payments p join lms_enrolments e on e.id = p.enrolment_id join lms_courses c on c.id = e.course_id
				where p.package_order_id = ? and not p.refund
				order by p.created_at, p.receipt_no
				""", (rs, rowNum) -> new Line(rs.getObject("id", UUID.class), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getBigDecimal("amount"), rs.getString("receipt_no")), order.id());
		return new Result(order.tranId(), order.status(), order.amount(), order.packageId(), titles[0], titles[1], lines);
	}

	private LiveExamPaymentGateway gateway() {
		LiveExamPaymentGateway gateway = gateways.getIfAvailable();
		if (gateway == null) {
			throw LmsPackageOrderTx.unavailable();
		}
		return gateway;
	}

	private static void rejectTranMismatch(String pathTranId, String bodyTranId) {
		if (bodyTranId != null && !bodyTranId.isBlank() && !bodyTranId.equals(pathTranId)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
	}

	/** {@code LmsPackageOrderResult}: the order, and once paid, each course with its share and receipt. */
	public record Result(String tranId, String status, BigDecimal amount, UUID packageId, String titleEn, String titleBn,
			List<Line> courses) {
	}

	public record Line(UUID courseId, String titleEn, String titleBn, BigDecimal amount, String receiptNo) {
	}

}
