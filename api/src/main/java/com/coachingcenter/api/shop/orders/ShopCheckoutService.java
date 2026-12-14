package com.coachingcenter.api.shop.orders;

import java.math.BigDecimal;
import java.time.Clock;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.coachingcenter.api.auth.StudentPhoneGuard;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.LiveExamPaymentGateway;
import com.coachingcenter.api.auth.PhoneNumbers;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.users.User;
import com.coachingcenter.api.users.UserRepository;

/**
 * Checkout, the SSLCommerz payments of bookstore orders, and the buyer's cancel (contracts 3.2). Mirrors {@code LmsOrderService}: the
 * return and the IPN both end in the same paid step, so whichever comes first does the work and the rest see it done.
 */
@Service
public class ShopCheckoutService {

	private static final Logger log = LoggerFactory.getLogger(ShopCheckoutService.class);

	/** The callback route; the gateway appends the tran id, then {@code /return} or {@code /ipn}. */
	public static final String CALLBACK_PATH = "/api/v1/shop/orders";

	/** The product category the gateway files a bookstore payment under. */
	static final String PRODUCT_CATEGORY = "book";

	/** Cash on delivery and pickup need no online payment; the courier area is this district (INSIDE only). */
	static final String INSIDE_DISTRICT = "Rajshahi";

	private static final String BDT = ShopOrderTx.BDT;

	private final ShopOrderTx tx;

	private final ShopQuoteService quotes;

	private final ShopSettings settings;

	private final ShopOrderViews views;

	private final ObjectProvider<LiveExamPaymentGateway> gateways;

	private final StudentPhoneGuard phones;

	private final UserRepository users;

	private final Clock clock;

	public ShopCheckoutService(ShopOrderTx tx, ShopQuoteService quotes, ShopSettings settings, ShopOrderViews views,
			ObjectProvider<LiveExamPaymentGateway> gateways, StudentPhoneGuard phones, UserRepository users, Clock clock) {
		this.tx = tx;
		this.quotes = quotes;
		this.settings = settings;
		this.views = views;
		this.gateways = gateways;
		this.phones = phones;
		this.users = users;
		this.clock = clock;
	}

	/** Where the browser goes after a payment: the order's page, with the outcome (ok, failed or cancelled). */
	public record Result(UUID orderId, String outcome) {
	}

	/**
	 * The checkout. The order is made at the total the buyer saw, and only when the server's quote agrees. Online payment (and a cash on
	 * delivery advance) starts SSLCommerz; cash on delivery without an advance and pickup are placed at once.
	 */
	public ShopOrderStarted checkout(UUID userId, ShopCheckoutRequest request) {
		ShopSettings.Values values = settings.get();
		String delivery = kind(request.deliveryKind(), "deliveryKind", ShopOrderKinds.INSIDE, ShopOrderKinds.OUTSIDE,
				ShopOrderKinds.PICKUP);
		ShopAddress address = address(request, ShopOrderKinds.PICKUP.equals(delivery));
		String payment = kind(request.paymentKind(), "paymentKind", ShopOrderKinds.ONLINE, ShopOrderKinds.COD,
				ShopOrderKinds.PAY_AT_PICKUP);
		String note = ShopSupport.text(request.note(), "note", 500, false);
		if (request.expectedTotal() == null) {
			throw ShopSupport.validation("expectedTotal", "This is required.");
		}
		ShopQuote quote = quotes.quote(request.items(), delivery, userId);
		if (quote.lines().isEmpty()) {
			throw ShopErrors.refuse("emptyCart");
		}
		refuseLines(quote);
		refuseDeliveryOrPayment(values, quote, address, delivery, payment);
		// The quote knows the account and its last phone; a blocked phone typed now is refused too.
		if (ShopOrderKinds.COD.equals(payment) && quotes.phoneBlocked(address.phone())) {
			throw ShopErrors.refuse("codBlocked");
		}
		if (quote.total().compareTo(request.expectedTotal()) != 0) {
			throw ShopErrors.refuse("priceChanged");
		}
		BigDecimal fee = quote.deliveryFee() == null ? BigDecimal.ZERO : quote.deliveryFee();
		boolean online = ShopOrderKinds.ONLINE.equals(payment);
		boolean advance = ShopOrderKinds.COD.equals(payment) && values.codAdvance() && fee.signum() > 0;
		boolean payNow = online || advance;
		// No gateway at all: refuse before any order is made. A 503 from the checkout then always means the order exists.
		if (payNow && gateways.getIfAvailable() == null) {
			throw ShopErrors.refuse("paymentUnavailable");
		}
		String status = payNow ? ShopOrderTx.AWAITING : ShopOrderTx.PLACED;
		String purpose = online ? ShopOrderTx.FULL : (advance ? ShopOrderTx.DELIVERY_FEE : null);
		BigDecimal amount = online ? quote.total() : (advance ? fee : null);
		String payPhone = payNow ? phones.phoneForPayment(userId, address.phone()) : null;
		ShopOrderTx.Placed placed = tx.place(userId, new ShopOrderTx.Draft(address, note, delivery, payment, quote, status, purpose,
				amount, values.orderPrefix()));
		if (!payNow) {
			return new ShopOrderStarted(placed.orderId(), placed.orderCode(), null);
		}
		return new ShopOrderStarted(placed.orderId(), placed.orderCode(), redirect(placed, userId, payPhone));
	}

	/** A new payment try for an order that still awaits payment: the order's own phone is used, as at checkout. */
	public ShopOrderStarted pay(UUID userId, UUID orderId) {
		if (gateways.getIfAvailable() == null) {
			throw ShopErrors.refuse("paymentUnavailable");
		}
		ShopOrderTx.Placed placed = tx.retry(userId, orderId, clock.instant());
		String payPhone = phones.phoneForPayment(userId, placed.phone());
		return new ShopOrderStarted(placed.orderId(), placed.orderCode(), redirect(placed, userId, payPhone));
	}

	/** The buyer cancels an order that is awaiting payment or placed. */
	public ShopMyOrder cancel(UUID userId, UUID orderId) {
		tx.cancel(userId, orderId, clock.instant());
		return views.detail(userId, orderId);
	}

	/** The browser's return from SSLCommerz. Without a validation id the gateway is asked what happened. */
	public Result returned(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		if (valId == null || valId.isBlank()) {
			lookupReturn(tranId);
		}
		else {
			grantOrLeavePending(tranId, valId);
		}
		return result(tranId);
	}

	/** SSLCommerz's server call. A gateway that cannot be reached is answered with 503, so SSLCommerz sends it again. */
	public void ipn(String tranId, String bodyTranId, String valId) {
		rejectTranMismatch(tranId, bodyTranId);
		grant(tranId, valId);
	}

	private String redirect(ShopOrderTx.Placed placed, UUID userId, String payPhone) {
		User user = users.findById(userId).orElseThrow(ShopSupport::notFound);
		String email = user.getEmail() == null ? "" : user.getEmail();
		return gateway().start(new LiveExamPaymentGateway.Checkout(placed.tranId(), placed.amount(), BDT,
				"Book order " + placed.orderCode(), placed.recipientName(), email, payPhone, CALLBACK_PATH, PRODUCT_CATEGORY))
			.redirectUrl();
	}

	private Result result(String tranId) {
		ShopOrderTx.Payment payment = tx.payment(tranId).orElseThrow(ShopSupport::notFound);
		String outcome = switch (payment.status()) {
			case ShopOrderTx.PAID -> "ok";
			case "CANCELLED" -> "cancelled";
			default -> "failed";
		};
		return new Result(payment.orderId(), outcome);
	}

	private void lookupReturn(String tranId) {
		ShopOrderTx.Payment existing = tx.payment(tranId).orElseThrow(ShopSupport::notFound);
		if (ShopOrderTx.PAID.equals(existing.status())) {
			return;
		}
		LiveExamPaymentGateway.Lookup lookup;
		try {
			lookup = gateway().lookup(tranId, existing.amount(), BDT);
		}
		catch (RuntimeException exception) {
			log.warn("sslcommerz query unreachable bookstore tranId={} error={}", tranId, exception.getClass().getSimpleName());
			return;
		}
		switch (lookup.kind()) {
			case PAID -> grantOrLeavePending(tranId, lookup.valId());
			case FAILED -> tx.mark(tranId, "FAILED", clock.instant());
			case CANCELLED -> tx.mark(tranId, "CANCELLED", clock.instant());
			case NONE, UNREACHABLE -> {
			}
		}
	}

	private void grantOrLeavePending(String tranId, String valId) {
		try {
			grant(tranId, valId);
		}
		catch (ApiException exception) {
			if (exception.code() != ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE) {
				throw exception;
			}
			log.warn("sslcommerz return left bookstore payment pending tranId={}", tranId);
		}
	}

	private void grant(String tranId, String valId) {
		ShopOrderTx.Payment payment = tx.payment(tranId).orElseThrow(ShopSupport::notFound);
		if (ShopOrderTx.PAID.equals(payment.status())) {
			log.info("bookstore payment already granted tranId={}", tranId);
			return;
		}
		LiveExamPaymentGateway.Verification verification = gateway().verify(tranId, valId, payment.amount(), BDT);
		tx.complete(tranId, verification, clock.instant());
	}

	private LiveExamPaymentGateway gateway() {
		LiveExamPaymentGateway gateway = gateways.getIfAvailable();
		if (gateway == null) {
			throw ShopOrderTx.unavailable();
		}
		return gateway;
	}

	/** The name and phone always; the district, area and street only for a delivery (a pickup keeps none of them). */
	private ShopAddress address(ShopCheckoutRequest request, boolean pickup) {
		String phone = request.phone() == null || request.phone().isBlank()
				? null
				: PhoneNumbers.normalize(request.phone());
		if (phone == null) {
			throw ShopSupport.validation("phone", "This is required.");
		}
		String name = ShopSupport.text(request.recipientName(), "recipientName", 200, true);
		if (pickup) {
			return new ShopAddress(name, phone, null, null, null);
		}
		return new ShopAddress(name, phone, ShopSupport.text(request.district(), "district", 100, true),
				ShopSupport.text(request.area(), "area", 200, true), ShopSupport.text(request.addressLine(), "addressLine", 500, true));
	}

	private static String kind(String value, String field, String... allowed) {
		if (value == null) {
			throw ShopSupport.validation(field, "This is required.");
		}
		for (String option : allowed) {
			if (option.equals(value)) {
				return value;
			}
		}
		throw ShopSupport.validation(field, "Choose one of the options.");
	}

	private static void refuseLines(ShopQuote quote) {
		for (ShopQuote.Line line : quote.lines()) {
			if (ShopQuote.GONE.equals(line.problem())) {
				throw ShopErrors.refuse("notPublished");
			}
			if (ShopQuote.OUT_OF_STOCK.equals(line.problem())) {
				throw ShopErrors.refuse("outOfStock");
			}
			if (ShopQuote.NOT_ENOUGH_STOCK.equals(line.problem()) || ShopQuote.SHARED_STOCK.equals(line.problem())) {
				throw ShopErrors.refuse("notEnoughStock");
			}
		}
	}

	private static void refuseDeliveryOrPayment(ShopSettings.Values values, ShopQuote quote, ShopAddress address, String delivery,
			String payment) {
		if (ShopOrderKinds.PICKUP.equals(delivery)) {
			if (!values.pickupEnabled() || !ShopOrderKinds.PAY_AT_PICKUP.equals(payment)) {
				throw ShopErrors.refuse("pickupDisabled");
			}
		}
		else if (ShopOrderKinds.PAY_AT_PICKUP.equals(payment)) {
			throw ShopErrors.refuse("deliveryArea");
		}
		else if (ShopOrderKinds.INSIDE.equals(delivery) && !INSIDE_DISTRICT.equalsIgnoreCase(address.district())) {
			throw ShopErrors.refuse("deliveryArea");
		}
		if (ShopOrderKinds.COD.equals(payment)) {
			if (!values.codEnabled()) {
				throw ShopErrors.refuse("codDisabled");
			}
			if (ShopQuote.BLOCKED.equals(quote.codBlockedReason())) {
				throw ShopErrors.refuse("codBlocked");
			}
			if (ShopQuote.TOO_MANY_OPEN.equals(quote.codBlockedReason())) {
				throw ShopErrors.refuse("codTooManyOpen");
			}
		}
	}

	private static void rejectTranMismatch(String pathTranId, String bodyTranId) {
		if (bodyTranId != null && !bodyTranId.isBlank() && !bodyTranId.equals(pathTranId)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
	}

}
