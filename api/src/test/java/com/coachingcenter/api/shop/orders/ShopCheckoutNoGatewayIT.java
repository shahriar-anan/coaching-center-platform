package com.coachingcenter.api.shop.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopTestData;

/**
 * Checkout with no payment gateway at all (the test setup leaves SSLCommerz unset): paying now is refused with a 409 before any order is
 * made, and an order that needs no payment is still placed.
 */
@SpringBootTest
@Transactional
class ShopCheckoutNoGatewayIT extends PostgresIntegrationTest {

	@Autowired
	private ShopCheckoutService checkout;

	@Autowired
	private ShopQuoteService quotes;

	@Autowired
	private ShopSettings settings;

	@Autowired
	private JdbcTemplate jdbc;

	@Test
	void anOnlineCheckoutIsRefusedAndMakesNoOrder() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("No gateway " + UUID.randomUUID(), 300, 5);
		BigDecimal expected = new BigDecimal("300").add(settings.get().insideFee());

		assertThatThrownBy(() -> checkout.checkout(buyer, request(buyer, "INSIDE", "ONLINE", book, expected)))
			.isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code()).isEqualTo(ErrorCode.SHOP_REFUSED))
			.hasMessage("shopErrors.paymentUnavailable");
		Integer orders = jdbc.queryForObject("select count(*) from shop_orders where user_id = ?", Integer.class, buyer);
		assertThat(orders).isZero();
	}

	@Test
	void aPickupNeedsNoGatewayAndIsPlaced() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("No gateway pickup " + UUID.randomUUID(), 300, 5);
		BigDecimal expected = quotes.quote(List.of(new ShopCartItem(book, null, 1)), "PICKUP", buyer).total();

		ShopOrderStarted started = checkout.checkout(buyer, request(buyer, "PICKUP", "PAY_AT_PICKUP", book, expected));

		String status = jdbc.queryForObject("select status from shop_orders where id = ?", String.class, started.orderId());
		assertThat(status).isEqualTo("PLACED");
	}

	@Test
	void payingAgainIsRefused() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");

		assertThatThrownBy(() -> checkout.pay(buyer, UUID.randomUUID())).isInstanceOf(ApiException.class)
			.hasMessage("shopErrors.paymentUnavailable");
	}

	private ShopCheckoutRequest request(UUID buyer, String delivery, String payment, UUID book, BigDecimal expected) {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, buyer);
		return new ShopCheckoutRequest("Test Buyer", phone, "Rajshahi", "Binodpur", "Road 1", List.of(new ShopCartItem(book, null, 1)),
				delivery, payment, null, expected);
	}

}
