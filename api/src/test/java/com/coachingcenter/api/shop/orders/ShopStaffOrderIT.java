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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopTestData;
import tools.jackson.databind.ObjectMapper;

/** Staff steps over HTTP: the step checks, the money permission, stock back on cancel, and a courier in use (not written to run yet). */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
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

	@Test
	void aBulkShipMovesOnlyPackedOrders() throws Exception {
		MvcResult created = mockMvc.perform(post("/api/v1/staff/shop/couriers").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Bulk courier\",\"trackingUrl\":null,\"active\":true,\"position\":0}"))
			.andExpect(status().isOk())
			.andReturn();
		UUID courier = UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
		UUID book = new ShopTestData(jdbc).publishedBook("Staff bulk " + UUID.randomUUID(), 200, 4);
		UUID packed = new ShopTestData(jdbc).order(buyer, "PACKED", "COD", book, 1, 200);
		UUID shipped = new ShopTestData(jdbc).order(buyer, "SHIPPED", "COD", book, 1, 200);
		UUID confirmed = new ShopTestData(jdbc).order(buyer, "CONFIRMED", "COD", book, 1, 200);

		// A shipped order is not shipped again (nor its courier changed) by the bulk step; only the packed one moves.
		String body = "{\"ids\":[\"" + packed + "\",\"" + shipped + "\",\"" + confirmed + "\"],\"action\":\"SHIP\",\"courierId\":\"" + courier
				+ "\"}";
		mockMvc.perform(post("/api/v1/staff/shop/orders/bulk").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.changed").value(1))
			.andExpect(jsonPath("$.refused.length()").value(2))
			.andExpect(jsonPath("$.refused[0].key").value("statusStep"))
			.andExpect(jsonPath("$.refused[1].key").value("statusStep"));

		assertThat(statusOf(packed)).isEqualTo("SHIPPED");
		assertThat(statusOf(shipped)).isEqualTo("SHIPPED");
		assertThat(statusOf(confirmed)).isEqualTo("CONFIRMED");
		Integer tracking = jdbc.queryForObject("select count(*) from shop_order_events where order_id = ? and kind = 'TRACKING'",
				Integer.class, shipped);
		assertThat(tracking).isZero();
	}

	@Test
	void aDeadOrderShowsNothingDue() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Staff dead " + UUID.randomUUID(), 200, 4);
		// The row keeps its due (200, unpaid cash on delivery); the screens show 0 once the order is cancelled, returned or expired.
		UUID cancelled = new ShopTestData(jdbc).order(buyer, "CANCELLED", "COD", book, 1, 200);
		UUID returned = new ShopTestData(jdbc).order(buyer, "RETURNED", "COD", book, 1, 200);
		UUID open = new ShopTestData(jdbc).order(buyer, "CONFIRMED", "COD", book, 1, 200);

		for (UUID dead : new UUID[] { cancelled, returned }) {
			mockMvc.perform(get("/api/v1/staff/shop/orders/" + dead).header("Authorization", "Bearer " + master))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.due").value(0));
		}
		mockMvc.perform(get("/api/v1/staff/shop/orders/" + open).header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.due").value(200));
	}

	private String statusOf(UUID orderId) {
		return jdbc.queryForObject("select status from shop_orders where id = ?", String.class, orderId);
	}

	private Integer stockOf(UUID bookId) {
		return jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, bookId);
	}

}
