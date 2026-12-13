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

/** Checkout: the refusals in their order, and an online start that takes no stock (not written to run yet). */
@SpringBootTest
@Transactional
class ShopCheckoutIT extends PostgresIntegrationTest {

	@Autowired
	private ShopCheckoutService checkout;

	@Autowired
	private ShopSettings settings;

	@Autowired
	private JdbcTemplate jdbc;

	@Test
	void anOnlineCheckoutStartsAnAwaitingOrderAndTakesNoStock() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Checkout start " + UUID.randomUUID(), 400, 5);
		BigDecimal expected = new BigDecimal("800").add(settings.get().insideFee());

		ShopOrderStarted started = checkout.checkout(buyer, request(buyer, "INSIDE", "ONLINE", book, 2, expected));

		String status = jdbc.queryForObject("select status from shop_orders where id = ?", String.class, started.orderId());
		Integer stock = jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, book);
		Integer pending = jdbc.queryForObject("select count(*) from shop_payments where order_id = ? and status = 'PENDING' and purpose = 'FULL'",
				Integer.class, started.orderId());
		assertThat(status).isEqualTo("AWAITING_PAYMENT");
		assertThat(stock).isEqualTo(5);
		assertThat(pending).isEqualTo(1);
	}

	@Test
	void anEmptyCartIsRefused() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");

		assertThatThrownBy(() -> checkout.checkout(buyer, request(buyer, "INSIDE", "ONLINE", null, 0, BigDecimal.ZERO)))
			.isInstanceOf(ApiException.class)
			.isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.code()).isEqualTo(ErrorCode.SHOP_REFUSED))
			.hasMessage("shopErrors.emptyCart");
	}

	@Test
	void aSoldOutBookRefusesTheCheckout() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Checkout sold out " + UUID.randomUUID(), 300, 0);

		assertThatThrownBy(() -> checkout.checkout(buyer, request(buyer, "INSIDE", "ONLINE", book, 1, new BigDecimal("1"))))
			.isInstanceOf(ApiException.class)
			.hasMessage("shopErrors.outOfStock");
	}

	@Test
	void aPriceChangeSinceTheQuoteIsRefused() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Checkout price " + UUID.randomUUID(), 300, 5);

		assertThatThrownBy(() -> checkout.checkout(buyer, request(buyer, "INSIDE", "ONLINE", book, 1, new BigDecimal("1"))))
			.isInstanceOf(ApiException.class)
			.hasMessage("shopErrors.priceChanged");
	}

	@Test
	void aBlockedBuyerCannotPayOnDelivery() {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Checkout blocked " + UUID.randomUUID(), 300, 5);
		jdbc.update("insert into shop_cod_blocks (id, user_id, reason) values (?, ?, 'test block')", UUID.randomUUID(), buyer);
		BigDecimal expected = new BigDecimal("300").add(settings.get().insideFee());

		assertThatThrownBy(() -> checkout.checkout(buyer, request(buyer, "INSIDE", "COD", book, 1, expected)))
			.isInstanceOf(ApiException.class)
			.hasMessage("shopErrors.codBlocked");
	}

	private ShopCheckoutRequest request(UUID buyer, String delivery, String payment, UUID book, int qty, BigDecimal expected) {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, buyer);
		List<ShopCartItem> items = book == null ? List.of() : List.of(new ShopCartItem(book, null, qty));
		return new ShopCheckoutRequest("Test Buyer", phone, "Rajshahi", "Binodpur", "Road 1", items, delivery, payment, null, expected);
	}

}
