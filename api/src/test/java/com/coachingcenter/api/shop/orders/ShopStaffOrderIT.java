package com.coachingcenter.api.shop.orders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopTestData;
import tools.jackson.databind.ObjectMapper;

/** Staff steps over HTTP: the step checks, the money permission, stock back on cancel, and a courier in use (not written to run yet). */
@SpringBootTest
@AutoConfigureMockMvc
class ShopStaffOrderIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private String master;

	private String systemAdmin;

	private UUID buyer;

	@BeforeEach
	void setUp() throws Exception {
		master = ShopOrderTestLogin.token(mockMvc, jdbc, ShopOrderTestLogin.staff(jdbc, passwords, "MASTER_ADMIN"));
		systemAdmin = ShopOrderTestLogin.token(mockMvc, jdbc, ShopOrderTestLogin.staff(jdbc, passwords, "SYSTEM_ADMIN"));
		buyer = LmsTestData.user(jdbc, "STUDENT");
	}

	@Test
	void confirmTakesTheStockAndWritesAnEvent() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Staff confirm " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 2, 200);

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"CONFIRM\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CONFIRMED"));

		assertThat(stockOf(book)).isEqualTo(2);
		Integer events = jdbc.queryForObject("select count(*) from shop_order_events where order_id = ? and kind = 'CONFIRM'", Integer.class,
				order);
		assertThat(events).isEqualTo(1);
	}

	@Test
	void aWrongStepIsRefused() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Staff wrong " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 1, 200);

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"DELIVER\"}"))
			.andExpect(status().isConflict());
	}

	@Test
	void aSystemAdminCannotCancelButTheMasterAdminCancelsAndGetsTheStockBack() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Staff cancel " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 2, 200);
		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"kind\":\"CONFIRM\"}"))
			.andExpect(status().isOk());

		String cancel = "{\"kind\":\"CANCEL\",\"reason\":\"Test cancel\"}";
		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + systemAdmin)
			.contentType(MediaType.APPLICATION_JSON).content(cancel))
			.andExpect(status().isForbidden());

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content(cancel))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("CANCELLED"));
		assertThat(stockOf(book)).isEqualTo(4);
	}

	@Test
	void aCourierInUseCannotBeDeleted() throws Exception {
		MvcResult created = mockMvc.perform(post("/api/v1/staff/shop/couriers").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Test courier\",\"trackingUrl\":null,\"active\":true,\"position\":0}"))
			.andExpect(status().isOk())
			.andReturn();
		UUID courier = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
		UUID book = new ShopTestData(jdbc).publishedBook("Staff courier " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 1, 200);
		jdbc.update("update shop_orders set courier_id = ? where id = ?", courier, order);

		mockMvc.perform(delete("/api/v1/staff/shop/couriers/" + courier).header("Authorization", "Bearer " + master))
			.andExpect(status().isConflict());
	}

	@Test
	void theOrderListNeedsStaffAndCountsTheTabs() throws Exception {
		mockMvc.perform(get("/api/v1/staff/shop/orders?status=NEEDS_ACTION").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.counts.NEEDS_ACTION").exists());
	}

	private Integer stockOf(UUID bookId) {
		return jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, bookId);
	}

}
