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

	@Test
	void aBookInASetAndOnItsOwnSharesItsCopies() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID shared = data.publishedBook("Quote shared " + UUID.randomUUID(), 300, 3);
		UUID other = data.publishedBook("Quote other " + UUID.randomUUID(), 200, 10);
		UUID set = set(shared, other);

		// Each line fits alone (2 of 3), but together they need 4 copies of the shared book: each may keep 1.
		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(null, set, 2), new ShopCartItem(shared, null, 2)), "INSIDE", null);

		assertThat(quote.lines()).allSatisfy(line -> {
			assertThat(line.problem()).isEqualTo(ShopQuote.NOT_ENOUGH_STOCK);
			assertThat(line.maxQty()).isEqualTo(1);
		});
		assertThat(quote.subtotal()).isEqualByComparingTo("0");
	}

	@Test
	void aLineLeftWithNoCopiesIsSharedStock() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID shared = data.publishedBook("Quote taken " + UUID.randomUUID(), 300, 2);
		UUID other = data.publishedBook("Quote taken other " + UUID.randomUUID(), 200, 10);
		UUID set = set(shared, other);

		// The set takes both copies: the book on its own has none left, and the set may keep 1 beside it.
		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(null, set, 2), new ShopCartItem(shared, null, 1)), "INSIDE", null);

		ShopQuote.Line setLine = quote.lines().get(0);
		ShopQuote.Line bookLine = quote.lines().get(1);
		assertThat(setLine.problem()).isEqualTo(ShopQuote.NOT_ENOUGH_STOCK);
		assertThat(setLine.maxQty()).isEqualTo(1);
		assertThat(bookLine.problem()).isEqualTo(ShopQuote.SHARED_STOCK);
		assertThat(bookLine.maxQty()).isNull();
	}

	@Test
	void aSetAndItsBookFitWhenTheStockCoversBoth() {
		ShopTestData data = new ShopTestData(jdbc);
		UUID shared = data.publishedBook("Quote enough " + UUID.randomUUID(), 300, 4);
		UUID other = data.publishedBook("Quote enough other " + UUID.randomUUID(), 200, 10);
		UUID set = set(shared, other);

		ShopQuote quote = quotes.quote(List.of(new ShopCartItem(null, set, 2), new ShopCartItem(shared, null, 2)), "INSIDE", null);

		assertThat(quote.lines()).allSatisfy(line -> assertThat(line.problem()).isNull());
	}

	/** A published set of the given books, at 100. */
	private UUID set(UUID... books) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into shop_sets (id, title_en, title_bn, price, status) values (?, ?, ?, 100, 'PUBLISHED')", id,
				"Set " + id.toString().substring(0, 8), "Set");
		for (int i = 0; i < books.length; i++) {
			jdbc.update("insert into shop_set_books (set_id, book_id, position) values (?, ?, ?)", id, books[i], i);
		}
		return id;
	}

}
