package com.coachingcenter.api.shop.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopTestData;

/** The cart quote: lines, the inside fee, and the lines that cannot be sold (not written to run yet). */
@SpringBootTest
@Transactional
class ShopQuoteIT extends PostgresIntegrationTest {

	@Autowired
	private ShopQuoteService quotes;

	@Autowired
	private ShopSettings settings;

	@Autowired
	private JdbcTemplate jdbc;

	@Test
	void theLinesAreSummedAndTheInsideFeeIsAdded() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID first = data.publishedBook("Quote first " + UUID.randomUUID(), 300, 10);
		UUID second = data.publishedBook("Quote second " + UUID.randomUUID(), 200, 10);

		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(first, null, 2), new ShopCartItem(second, null, 1)), "INSIDE", null);

		BigDecimal fee = settings.get().insideFee();
		assertThat(quote.subtotal()).isEqualByComparingTo("800");
		assertThat(quote.deliveryFee()).isEqualByComparingTo(fee);
		assertThat(quote.total()).isEqualByComparingTo(new BigDecimal("800").add(fee));
		assertThat(quote.lines()).hasSize(2);
	}

	@Test
	void aSoldOutBookIsListedWithItsProblemAndLeftOutOfTheSubtotal() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID soldOut = data.publishedBook("Quote sold out " + UUID.randomUUID(), 250, 0);

		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(soldOut, null, 1)), "INSIDE", null);

		assertThat(quote.lines()).hasSize(1);
		assertThat(quote.lines().get(0).problem()).isEqualTo(ShopQuote.OUT_OF_STOCK);
		assertThat(quote.subtotal()).isEqualByComparingTo("0");
	}

	@Test
	void aDraftBookIsGone() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID draft = data.draftBook("Quote draft " + UUID.randomUUID(), 180);

		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(draft, null, 1)), "INSIDE", null);

		assertThat(quote.lines().get(0).problem()).isEqualTo(ShopQuote.GONE);
	}

	@Test
	void aQuantityAboveTheStockIsNotEnough() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID few = data.publishedBook("Quote few " + UUID.randomUUID(), 150, 2);

		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(few, null, 5)), "INSIDE", null);

		assertThat(quote.lines().get(0).problem()).isEqualTo(ShopQuote.NOT_ENOUGH_STOCK);
	}

}
