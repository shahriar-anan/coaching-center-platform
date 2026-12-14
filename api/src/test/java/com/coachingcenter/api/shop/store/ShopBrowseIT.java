package com.coachingcenter.api.shop.store;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopTestData;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The public list: filters, facets, price range and sort (checked against {@code ShopPricing}), typo search, and the search misses.
 * Written for the bookstore; not run yet (13 Dec: API suites wait for the orchestrator).
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopBrowseIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private ShopPricing pricing;

	@Test
	void filtersAndFacetsCountEveryOtherFilter() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID categoryA = data.category("Law " + tag);
		UUID categoryB = data.category("Evidence " + tag);
		UUID inStock = data.book("Alpha " + tag, 300, 5, "PUBLISHED", categoryA);
		data.book("Beta " + tag, 500, 0, "PUBLISHED", categoryA);
		data.book("Gamma " + tag, 800, 0, "PUBLISHED", categoryB);
		jdbc.update("update shop_books set own = true where id = ?", inStock);

		JsonNode all = browse("q", tag);
		assertThat(all.get("total").asLong()).isEqualTo(3);
		assertThat(countOf(all.at("/facets/categories"), categoryA)).isEqualTo(2);
		assertThat(countOf(all.at("/facets/categories"), categoryB)).isEqualTo(1);
		assertThat(all.at("/facets/inStock").asLong()).isEqualTo(1);
		assertThat(all.at("/facets/own").asLong()).isEqualTo(1);

		JsonNode inStockOnly = browse("q", tag, "inStock", "true");
		assertThat(inStockOnly.get("total").asLong()).isEqualTo(1);
		assertThat(inStockOnly.at("/items/0/id").asText()).isEqualTo(inStock.toString());
		assertThat(inStockOnly.at("/items/0/availability").asText()).isEqualTo("IN_STOCK");

		// A facet leaves out its own filter: with a category picked, the other category keeps its count.
		JsonNode inA = browse("q", tag, "category", categoryA.toString());
		assertThat(inA.get("total").asLong()).isEqualTo(2);
		assertThat(countOf(inA.at("/facets/categories"), categoryB)).isEqualTo(1);
	}

	@Test
	void priceFilterAndSortAgreeWithShopPricing() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID category = data.category("Price " + tag);
		List<UUID> books = new ArrayList<>();
		for (int price : new int[] { 100, 250, 400, 650, 900 }) {
			books.add(data.book("Priced " + tag + " " + price, price, 10, "PUBLISHED", category));
		}
		// A sale price with open dates on the first book; a sale that already ended on the second (its list price stays).
		jdbc.update("update shop_books set sale_price = 80 where id = ?", books.get(0));
		jdbc.update("update shop_books set sale_price = 120, sale_ends_at = now() - interval '1 day' where id = ?", books.get(1));
		// Campaigns over picked books only: a percent off the third, a fixed amount off the fourth.
		campaign(jdbc, "PERCENT", BigDecimal.TEN, books.get(2));
		campaign(jdbc, "FIXED", BigDecimal.valueOf(100), books.get(3));

		Map<UUID, ShopPricing.Price> expected = pricing.prices(books, pricing.context(null));
		JsonNode sorted = browse("q", tag, "sort", "PRICE_ASC");
		assertThat(sorted.get("total").asLong()).isEqualTo(5);
		List<String> order = new ArrayList<>();
		for (JsonNode item : sorted.get("items")) {
			UUID id = UUID.fromString(item.get("id").asText());
			assertThat(item.at("/price/price").decimalValue()).isEqualByComparingTo(expected.get(id).price());
			order.add(id.toString());
		}
		List<String> byPrice = books.stream().sorted((a, b) -> expected.get(a).price().compareTo(expected.get(b).price()))
			.map(UUID::toString).toList();
		assertThat(order).containsExactlyElementsOf(byPrice);

		// The range uses the shown price: 190 to 600 holds 250 (the ended sale does not count), 360 (10% off 400) and 550 (100 off 650).
		JsonNode range = browse("q", tag, "min", "190", "max", "600");
		Set<String> inRange = new HashSet<>();
		range.get("items").forEach(item -> inRange.add(item.get("id").asText()));
		Set<String> wanted = new HashSet<>();
		for (UUID id : books) {
			BigDecimal price = expected.get(id).price();
			if (price.compareTo(BigDecimal.valueOf(190)) >= 0 && price.compareTo(BigDecimal.valueOf(600)) <= 0) {
				wanted.add(id.toString());
			}
		}
		assertThat(inRange).isEqualTo(wanted);
		assertThat(wanted).hasSize(3);
	}

	@Test
	void typosFindBooksAndAMissIsLogged() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID book = data.book("Evidence Act " + tag, 350, 5, "PUBLISHED", null);

		JsonNode typo = browse("q", "evidnce act " + tag);
		assertThat(ids(typo)).contains(book.toString());

		// Shares no letters with the tag, so the similarity match cannot pick up the book above.
		String missing = "qzjxvkwp" + System.nanoTime();
		JsonNode none = browse("q", missing);
		assertThat(none.get("total").asLong()).isZero();
		assertThat(none.has("didYouMean")).isFalse();
		Long logged = jdbc.queryForObject("select count from shop_search_misses where query = ?", Long.class, missing);
		assertThat(logged).isEqualTo(1L);
	}

	@Test
	void draftsAndHiddenBooksAreNotListed() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID published = data.book("Visible " + tag, 200, 5, "PUBLISHED", null);
		UUID draft = data.book("Draft " + tag, 200, 5, "DRAFT", null);
		UUID hidden = data.book("Hidden " + tag, 200, 5, "HIDDEN", null);

		JsonNode result = browse("q", tag);
		assertThat(result.get("total").asLong()).isEqualTo(1);
		assertThat(ids(result)).containsExactly(published.toString()).doesNotContain(draft.toString(), hidden.toString());

		JsonNode suggestions = json.readTree(mockMvc.perform(get("/api/v1/public/shop/suggest").param("q", tag))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(suggestions.get("books").get(0).get("id").asText()).isEqualTo(published.toString());
	}

	private void campaign(JdbcTemplate jdbc, String kind, BigDecimal value, UUID book) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into shop_discounts (id, title, kind, value, scope, active) values (?, ?, ?, ?, 'BOOKS', true)
				""", id, "Test " + id, kind, value);
		jdbc.update("insert into shop_discount_books (discount_id, book_id) values (?, ?)", id, book);
	}

	private JsonNode browse(String... keyValues) throws Exception {
		MockHttpServletRequestBuilder request = get("/api/v1/public/shop/books");
		for (int i = 0; i < keyValues.length; i += 2) {
			request.param(keyValues[i], keyValues[i + 1]);
		}
		return json.readTree(mockMvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
	}

	private static long countOf(JsonNode facet, UUID id) {
		for (JsonNode row : facet) {
			if (id.toString().equals(row.get("id").asText())) {
				return row.get("count").asLong();
			}
		}
		return 0;
	}

	private static List<String> ids(JsonNode page) {
		List<String> ids = new ArrayList<>();
		page.get("items").forEach(item -> ids.add(item.get("id").asText()));
		return ids;
	}

}
