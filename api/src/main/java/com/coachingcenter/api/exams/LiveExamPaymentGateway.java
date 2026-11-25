package com.coachingcenter.api.exams;

import java.math.BigDecimal;

public interface LiveExamPaymentGateway {

	Started start(Checkout checkout);

	Verification verify(String tranId, String valId, BigDecimal amount, String currency);

	Lookup lookup(String tranId, BigDecimal amount, String currency);

	/**
	 * {@code callbackPath} is the route the gateway calls back on, without the tran id: exam orders use
	 * {@link Checkout#EXAM_CALLBACK_PATH}, course orders their own. {@code productCategory} is what the gateway files the payment under.
	 */
	record Checkout(String tranId, BigDecimal amount, String currency, String productName, String customerName,
			String email, String phone, String callbackPath, String productCategory) {

		/** The callback route of exam orders. */
		public static final String EXAM_CALLBACK_PATH = "/api/v1/live-exam-orders";

		/** An exam order checkout: exam callbacks and the category "exam". */
		public Checkout(String tranId, BigDecimal amount, String currency, String productName, String customerName,
				String email, String phone) {
			this(tranId, amount, currency, productName, customerName, email, phone, EXAM_CALLBACK_PATH, "exam");
		}

	}

	record Started(String redirectUrl) {
	}

	/**
	 * {@code paymentChannel} is the payer's channel as the gateway names it (for example {@code BKASH-BKash}), or null.
	 * {@code riskLevel} is the gateway's risk flag for the payment (SSLCommerz {@code risk_level}, "0" or "1"), or null.
	 */
	record Verification(Outcome outcome, String tranId, BigDecimal amount, String currency, String valId,
			String paymentChannel, String riskLevel) {

		public enum Outcome {

			VALID, INVALID, UNREACHABLE

		}

		public static Verification valid(String tranId, BigDecimal amount, String currency, String valId) {
			return valid(tranId, amount, currency, valId, null, null);
		}

		public static Verification valid(String tranId, BigDecimal amount, String currency, String valId,
				String paymentChannel) {
			return valid(tranId, amount, currency, valId, paymentChannel, null);
		}

		public static Verification valid(String tranId, BigDecimal amount, String currency, String valId,
				String paymentChannel, String riskLevel) {
			return new Verification(Outcome.VALID, tranId, amount, currency, valId, paymentChannel, riskLevel);
		}

		public static Verification invalid() {
			return new Verification(Outcome.INVALID, null, null, null, null, null, null);
		}

		public static Verification unreachable() {
			return new Verification(Outcome.UNREACHABLE, null, null, null, null, null, null);
		}

	}

	record Lookup(Kind kind, String valId) {

		public enum Kind {

			PAID, FAILED, CANCELLED, NONE, UNREACHABLE

		}

		public static Lookup paid(String valId) {
			return new Lookup(Kind.PAID, valId);
		}

		public static Lookup of(Kind kind) {
			return new Lookup(kind, null);
		}

	}

}
