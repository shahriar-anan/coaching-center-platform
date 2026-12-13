package com.coachingcenter.api.shop.engage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopTestData;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopWishlistIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	private JdbcTemplate jdbc;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		data = new ShopTestData(jdbc);
	}

	@Test
	void wishlistAddsListsAndRemovesAPublishedBook() throws Exception {
		UUID book = data.publishedBook("Wished", 300, 9);
		String token = token(student());

		mockMvc.perform(put("/api/v1/shop/wishlist/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());
		mockMvc.perform(put("/api/v1/shop/wishlist/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());

		mockMvc.perform(get("/api/v1/shop/wishlist/ids").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasItem(book.toString())));
		mockMvc.perform(get("/api/v1/shop/wishlist").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$", hasSize(1)))
			.andExpect(jsonPath("$[0].id").value(book.toString()))
			.andExpect(jsonPath("$[0].availability").value("IN_STOCK"))
			.andExpect(jsonPath("$[0].rating").value(nullValue()))
			.andExpect(jsonPath("$[0].price.price").value(300.0))
			.andExpect(jsonPath("$[0].price.source").value("LIST"));

		mockMvc.perform(delete("/api/v1/shop/wishlist/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/v1/shop/wishlist/ids").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void aDraftBookCannotBeWished() throws Exception {
		UUID draft = data.draftBook("Not yet published", 300);

		mockMvc.perform(put("/api/v1/shop/wishlist/{bookId}", draft).header("Authorization", "Bearer " + token(student())))
			.andExpect(status().isNotFound());
	}

	@Test
	void aBookHiddenAfterBeingWishedLeavesTheList() throws Exception {
		UUID book = data.publishedBook("Hidden later", 300, 9);
		String token = token(student());
		mockMvc.perform(put("/api/v1/shop/wishlist/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());

		jdbc.update("update shop_books set status = 'HIDDEN' where id = ?", book);

		mockMvc.perform(get("/api/v1/shop/wishlist").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$", hasSize(0)));
		mockMvc.perform(get("/api/v1/shop/wishlist/ids").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void cardShowsSaleAndLowStockBadges() throws Exception {
		UUID book = data.publishedBook("Almost gone", 300, 2);
		jdbc.update("update shop_books set sale_price = 250 where id = ?", book);
		String token = token(student());
		mockMvc.perform(put("/api/v1/shop/wishlist/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());

		mockMvc.perform(get("/api/v1/shop/wishlist").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$[0].availability").value("LOW"))
			.andExpect(jsonPath("$[0].stockLeft").value(2))
			.andExpect(jsonPath("$[0].badges", hasItem("SALE")))
			.andExpect(jsonPath("$[0].badges", hasItem("LOW")))
			.andExpect(jsonPath("$[0].price.price").value(250.0))
			.andExpect(jsonPath("$[0].price.listPrice").value(300.0))
			.andExpect(jsonPath("$[0].price.source").value("SALE"));
	}

	@Test
	void stockAlertWaitsForAnOutOfStockBook() throws Exception {
		UUID book = data.publishedBook("Sold out", 300, 0);
		String token = token(student());

		mockMvc.perform(put("/api/v1/shop/stock-alerts/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/v1/shop/stock-alerts/ids").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$", hasItem(book.toString())));

		mockMvc.perform(delete("/api/v1/shop/stock-alerts/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/v1/shop/stock-alerts/ids").header("Authorization", "Bearer " + token))
			.andExpect(jsonPath("$", hasSize(0)));
	}

	@Test
	void stockAlertStoresNothingForABookThatCanBeBoughtNow() throws Exception {
		UUID book = data.publishedBook("On the shelf", 300, 5);
		String token = token(student());

		mockMvc.perform(put("/api/v1/shop/stock-alerts/{bookId}", book).header("Authorization", "Bearer " + token))
			.andExpect(status().isNoContent());

		Integer stored = jdbc.queryForObject("select count(*) from shop_stock_alerts where book_id = ?", Integer.class, book);
		assertThat(stored).isZero();
	}

	@Test
	void wishlistNeedsASignIn() throws Exception {
		mockMvc.perform(get("/api/v1/shop/wishlist")).andExpect(status().isUnauthorized());
	}

	@Test
	void staffCannotUseTheStudentWishlist() throws Exception {
		UUID master = EngageTestSupport.account(jdbc, passwords, "MASTER_ADMIN");

		mockMvc.perform(get("/api/v1/shop/wishlist/ids").header("Authorization", "Bearer " + token(master)))
			.andExpect(status().isForbidden());
	}

	private UUID student() {
		return EngageTestSupport.account(jdbc, passwords, "STUDENT");
	}

	private String token(UUID userId) throws Exception {
		return EngageTestSupport.token(mockMvc, jdbc, userId);
	}

}
