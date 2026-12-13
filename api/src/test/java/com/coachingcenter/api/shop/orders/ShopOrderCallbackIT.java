package com.coachingcenter.api.shop.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.FakeLiveExamPaymentGateway;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopTestData;

/**
 * The payment callbacks of an order: the IPN and the return in order, a repeat, an invalid verdict, an unreachable gateway, and a payment
 * after the buyer cancelled (not written to run yet). The gateway is the fake one; the real SSLCommerz is never called here.
 */
@SpringBootTest
@Transactional
@Import(ShopOrderCallbackIT.GatewayConfig.class)
class ShopOrderCallbackIT extends PostgresIntegrationTest {

	@Autowired
	private ShopCheckoutService checkout;

	@Autowired
	private FakeLiveExamPaymentGateway gateway;

	@Autowired
	private ShopSettings settings;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID buyer;

	private UUID book;

	@BeforeEach
	void setUp() {
		gateway.reset();
		buyer = LmsTestData.user(jdbc, "STUDENT");
		book = new ShopTestData(jdbc).publishedBook("Callback " + UUID.randomUUID(), 250, 6);
	}

	@Test
	void theIpnThenTheReturnConfirmsTheOrderAndTakesItsStock() {
		UUID order = startOnlineOrder(2);
		String tran = tranOf(order);
		BigDecimal total = totalOf(order);

		checkout.ipn(tran, null, "val-1");
		ShopCheckoutService.Result returned = checkout.returned(tran, null, "val-1");

		assertThat(returned.outcome()).isEqualTo("ok");
		assertThat(statusOf(order)).isEqualTo("CONFIRMED");
		assertThat(paidOf(order)).isEqualByComparingTo(total);
		assertThat(stockOf(book)).isEqualTo(4);
	}

	@Test
	void aRepeatedIpnDoesNotPayTwice() {
		UUID order = startOnlineOrder(1);
		String tran = tranOf(order);
		BigDecimal total = totalOf(order);

		checkout.ipn(tran, null, "val-1");
		checkout.ipn(tran, null, "val-1");

		assertThat(paidOf(order)).isEqualByComparingTo(total);
		assertThat(stockOf(book)).isEqualTo(5);
	}

	@Test
	void anInvalidVerdictLeavesTheOrderAwaitingPayment() {
		UUID order = startOnlineOrder(1);
		gateway.mode(FakeLiveExamPaymentGateway.Mode.INVALID);

		checkout.ipn(tranOf(order), null, "val-bad");

		assertThat(statusOf(order)).isEqualTo("AWAITING_PAYMENT");
		assertThat(paidOf(order)).isEqualByComparingTo("0");
		assertThat(stockOf(book)).isEqualTo(6);
	}

	@Test
	void anUnreachableGatewayWritesNothing() {
		UUID order = startOnlineOrder(1);
		gateway.mode(FakeLiveExamPaymentGateway.Mode.UNREACHABLE);

		// SSLCommerz is answered 503 so it sends the IPN again later.
		assertThatThrownBy(() -> checkout.ipn(tranOf(order), null, "val-1")).isInstanceOfSatisfying(ApiException.class,
				exception -> assertThat(exception.code()).isEqualTo(ErrorCode.PAYMENT_GATEWAY_UNAVAILABLE));

		assertThat(statusOf(order)).isEqualTo("AWAITING_PAYMENT");
		String paymentStatus = jdbc.queryForObject("select status from shop_payments where order_id = ?", String.class, order);
		assertThat(paymentStatus).isEqualTo("PENDING");
	}

	@Test
	void aPaymentAfterTheBuyerCancelledKeepsTheMoneyAndAsksForARefund() {
		UUID order = startOnlineOrder(1);
		String tran = tranOf(order);
		checkout.cancel(buyer, order);

		checkout.ipn(tran, null, "val-1");

		assertThat(statusOf(order)).isEqualTo("CANCELLED");
		Integer refundDue = jdbc.queryForObject("select count(*) from shop_order_events where order_id = ? and kind = 'REFUND_DUE'",
				Integer.class, order);
		assertThat(refundDue).isEqualTo(1);
	}

	private UUID startOnlineOrder(int qty) {
		BigDecimal expected = new BigDecimal("250").multiply(BigDecimal.valueOf(qty)).add(settings.get().insideFee());
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, buyer);
		ShopCheckoutRequest request = new ShopCheckoutRequest("Test Buyer", phone, "Rajshahi", "Binodpur", "Road 1",
				List.of(new ShopCartItem(book, null, qty)), "INSIDE", "ONLINE", null, expected);
		return checkout.checkout(buyer, request).orderId();
	}

	private String tranOf(UUID order) {
		return jdbc.queryForObject("select tran_id from shop_payments where order_id = ? order by created_at desc limit 1", String.class,
				order);
	}

	private String statusOf(UUID order) {
		return jdbc.queryForObject("select status from shop_orders where id = ?", String.class, order);
	}

	private BigDecimal paidOf(UUID order) {
		return jdbc.queryForObject("select paid from shop_orders where id = ?", BigDecimal.class, order);
	}

	private BigDecimal totalOf(UUID order) {
		return jdbc.queryForObject("select total from shop_orders where id = ?", BigDecimal.class, order);
	}

	private Integer stockOf(UUID bookId) {
		return jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, bookId);
	}

	/** The fake gateway in place of SSLCommerz, which the test setup leaves unset. */
	@TestConfiguration
	static class GatewayConfig {

		@Bean
		@Primary
		FakeLiveExamPaymentGateway fakeGateway() {
			return new FakeLiveExamPaymentGateway();
		}

	}

}
