package com.coachingcenter.api.shop.orders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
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
import org.springframework.test.web.servlet.ResultActions;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopSettings;
import com.coachingcenter.api.shop.ShopTestData;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Client round, online orders (PLAN F9, F10): return and refund, reverse a paid online payment, delete with a snapshot. Written in
 * the client round; the API agents only compile it. The full run is the orchestrator's (TESTS-AND-RELEASE.md).
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopOrderClientRoundIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private ShopSettings settings;

	private String master;

	private String systemAdmin;

	@BeforeEach
	void setUp() throws Exception {
		master = ShopOrderTestLogin.token(mockMvc, jdbc, ShopOrderTestLogin.staff(jdbc, passwords, "MASTER_ADMIN"));
		systemAdmin = ShopOrderTestLogin.token(mockMvc, jdbc, ShopOrderTestLogin.staff(jdbc, passwords, "SYSTEM_ADMIN"));
	}

	@Test
	void returningEveryCopyForACourierFailureSetsReturnedWithoutACodBlock() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return courier " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "DELIVERED", "COD", book, 2, 200);

		returnsOf(order, master, returning("COURIER_FAILED", "0", null, book, 2, true))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("RETURNED"));

		assertThat(stockOf(book)).isEqualTo(6);
		assertThat(blocksOf(buyer)).isZero();
	}

	@Test
	void returningEveryCopyForACustomerReturnCountsTowardsTheCodBlock() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return customer " + UUID.randomUUID(), 200, 4);
		int threshold = settings.get().codBlockAfterReturns();
		for (int i = 1; i < threshold; i++) {
			new ShopTestData(jdbc).order(buyer, "RETURNED", "COD", book, 1, 200);
		}
		UUID order = new ShopTestData(jdbc).order(buyer, "DELIVERED", "COD", book, 1, 200);

		returnsOf(order, master, returning("CUSTOMER_RETURNED", "0", null, book, 1, true))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("RETURNED"));

		assertThat(blocksOf(buyer)).isEqualTo(1);
	}

	@Test
	void aPartialReturnKeepsTheStatusAndRecordsTheRefund() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return partial " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "DELIVERED", "ONLINE", book, 2, 200);

		returnsOf(order, master, returning("CUSTOMER_RETURNED", "200", "CASH", book, 1, true))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("DELIVERED"))
			.andExpect(jsonPath("$.returnable[0].returned").value(1))
			.andExpect(jsonPath("$.returns.length()").value(1));

		assertThat(refundOf(order)).isEqualByComparingTo("200");
		Integer refunds = jdbc.queryForObject(
				"select count(*) from shop_order_events where order_id = ? and kind = 'REFUND'", Integer.class, order);
		assertThat(refunds).isEqualTo(1);
	}

	@Test
	void aRefundAboveWhatWasPaidIsRefused() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return too high " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "DELIVERED", "ONLINE", book, 2, 200);

		returnsOf(order, master, returning("CUSTOMER_RETURNED", "1000", "CASH", null, 0, false))
			.andExpect(status().isConflict());

		assertThat(refundOf(order)).isEqualByComparingTo("0");
	}

	@Test
	void aPlacedCodOrderWithNothingPaidCannotGiveBackCopies() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return placed " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 1, 200);

		returnsOf(order, master, returning("CUSTOMER_RETURNED", "0", null, book, 1, true))
			.andExpect(status().isConflict());

		assertThat(stockOf(book)).isEqualTo(4);
	}

	@Test
	void aCancelledPaidOrderTakesARefundOnlyAndShowsNothingReturnable() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return cancelled " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "CANCELLED", "ONLINE", book, 1, 200);

		returnsOf(order, master, returning("CUSTOMER_RETURNED", "0", null, book, 1, true))
			.andExpect(status().isConflict());
		returnsOf(order, master, returning("PAYMENT_FAILED", "100", "BKASH", null, 0, false))
			.andExpect(status().isOk());

		mockMvc.perform(get("/api/v1/staff/shop/orders/" + order).header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.returnable.length()").value(0));
	}

	@Test
	void aWrittenOffCopyLeavesTheCountAndALaterDeleteDoesNotPutItBack() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Return damaged " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 1, 200);
		UUID courier = courier("Damage courier");
		advance(order, "{\"kind\":\"CONFIRM\"}");
		advance(order, "{\"kind\":\"PACK\"}");
		advance(order, "{\"kind\":\"SHIP\",\"courierId\":\"" + courier + "\"}");
		assertThat(stockOf(book)).isEqualTo(3);

		returnsOf(order, master, returning("DAMAGED", "0", null, book, 1, false))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("RETURNED"));

		assertThat(stockOf(book)).isEqualTo(3);
		Integer returnMoves = jdbc.queryForObject(
				"select count(*) from shop_stock_moves where book_id = ? and order_id = ? and reason = 'RETURN' and delta = 1", Integer.class,
				book, order);
		Integer damagedMoves = jdbc.queryForObject(
				"select count(*) from shop_stock_moves where book_id = ? and order_id is null and reason = 'DAMAGED' and delta = -1",
				Integer.class, book);
		assertThat(returnMoves).isEqualTo(1);
		assertThat(damagedMoves).isGreaterThanOrEqualTo(1);

		mockMvc.perform(delete("/api/v1/staff/shop/orders/" + order + "?restock=true").header("Authorization", "Bearer " + master))
			.andExpect(status().isNoContent());
		assertThat(stockOf(book)).isEqualTo(3);
	}

	@Test
	void reversingAPaidOnlinePaymentMovesTheMoneyAndNeedsAPaidPayment() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Reverse paid " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "CONFIRMED", "ONLINE", book, 1, 200);
		jdbc.update("insert into shop_payments (id, order_id, tran_id, purpose, amount, status, paid_at) values (?, ?, ?, 'FULL', 200, 'PAID', now())",
				UUID.randomUUID(), order, "T" + UUID.randomUUID().toString().replace("-", "").substring(0, 30));
		String note = "{\"note\":\"Gateway reversed the charge\"}";

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/reverse-payment").header("Authorization", "Bearer " + systemAdmin)
			.contentType(MediaType.APPLICATION_JSON).content(note))
			.andExpect(status().isForbidden());

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/reverse-payment").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content(note))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.paid").value(0))
			.andExpect(jsonPath("$.due").value(200));

		String reversed = jdbc.queryForObject("select status from shop_payments where order_id = ?", String.class, order);
		assertThat(reversed).isEqualTo("REVERSED");

		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/reverse-payment").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content(note))
			.andExpect(status().isConflict());
	}

	@Test
	void aDeletedOrderTakesItsLinesAndKeepsTheStockHistoryAndASnapshot() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Delete order " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 2, 200);
		advance(order, "{\"kind\":\"CONFIRM\"}");
		assertThat(stockOf(book)).isEqualTo(2);

		UUID kept = new ShopTestData(jdbc).order(buyer, "PLACED", "COD", book, 1, 200);
		mockMvc.perform(delete("/api/v1/staff/shop/orders/" + kept + "?restock=true").header("Authorization", "Bearer " + systemAdmin))
			.andExpect(status().isForbidden());

		mockMvc.perform(get("/api/v1/staff/shop/orders/" + order + "/delete-preview").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.copies.length()").value(1))
			.andExpect(jsonPath("$.copies[0].qty").value(2));

		mockMvc.perform(delete("/api/v1/staff/shop/orders/" + order + "?restock=true").header("Authorization", "Bearer " + master))
			.andExpect(status().isNoContent());

		assertThat(stockOf(book)).isEqualTo(2 + 2);
		Integer orders = jdbc.queryForObject("select count(*) from shop_orders where id = ?", Integer.class, order);
		Integer lines = jdbc.queryForObject("select count(*) from shop_order_items where order_id = ?", Integer.class, order);
		Integer linked = jdbc.queryForObject("select count(*) from shop_stock_moves where order_id = ?", Integer.class, order);
		Integer history = jdbc.queryForObject("select count(*) from shop_stock_moves where book_id = ? and order_id is null", Integer.class, book);
		Integer snapshots = jdbc.queryForObject(
				"select count(*) from shop_deleted_records where record_id = ? and kind = 'ONLINE_ORDER' and stock_returned = true", Integer.class,
				order);
		assertThat(orders).isZero();
		assertThat(lines).isZero();
		assertThat(linked).isZero();
		assertThat(history).isGreaterThanOrEqualTo(2);
		assertThat(snapshots).isEqualTo(1);
	}

	@Test
	void nextActionsShowReturnsForADeliveredOrderAndDeleteOnlyForTheMasterAdmin() throws Exception {
		UUID buyer = LmsTestData.user(jdbc, "STUDENT");
		UUID book = new ShopTestData(jdbc).publishedBook("Next actions " + UUID.randomUUID(), 200, 4);
		UUID order = new ShopTestData(jdbc).order(buyer, "DELIVERED", "ONLINE", book, 1, 200);

		List<String> asMaster = nextActions(order, master);
		List<String> asSystem = nextActions(order, systemAdmin);
		assertThat(asMaster).contains("RETURN_REFUND", "DELETE");
		assertThat(asSystem).contains("RETURN_REFUND").doesNotContain("DELETE", "REVERSE_PAYMENT");
	}

	private ResultActions returnsOf(UUID order, String token, String body) throws Exception {
		return mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/returns").header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	/** A return body for one line (or none when {@code book} is null), refunded on a fixed past date. */
	private static String returning(String reason, String refund, String method, UUID book, int qty, boolean restock) {
		String lines = book == null ? "[]" : "[{\"bookId\":\"" + book + "\",\"qty\":" + qty + ",\"restock\":" + restock + "}]";
		String shown = method == null ? "null" : "\"" + method + "\"";
		return "{\"lines\":" + lines + ",\"reason\":\"" + reason + "\",\"note\":null,\"refundAmount\":" + refund
				+ ",\"refundMethod\":" + shown + ",\"refundedOn\":\"2026-12-01\"}";
	}

	private void advance(UUID order, String body) throws Exception {
		mockMvc.perform(post("/api/v1/staff/shop/orders/" + order + "/action").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isOk());
	}

	private UUID courier(String name) throws Exception {
		MvcResult created = mockMvc.perform(post("/api/v1/staff/shop/couriers").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\",\"trackingUrl\":null,\"active\":true,\"position\":0}"))
			.andExpect(status().isOk())
			.andReturn();
		return UUID.fromString(json.readTree(created.getResponse().getContentAsString()).get("id").asText());
	}

	private List<String> nextActions(UUID order, String token) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/v1/staff/shop/orders/" + order).header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andReturn();
		JsonNode node = json.readTree(result.getResponse().getContentAsString()).get("nextActions");
		List<String> out = new ArrayList<>();
		node.forEach(action -> out.add(action.asText()));
		return out;
	}

	private Integer blocksOf(UUID buyer) {
		return jdbc.queryForObject("select count(*) from shop_cod_blocks where user_id = ? and deleted_at is null", Integer.class, buyer);
	}

	private Integer stockOf(UUID bookId) {
		return jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, bookId);
	}

	private java.math.BigDecimal refundOf(UUID orderId) {
		return jdbc.queryForObject("select coalesce(refund_amount, 0) from shop_orders where id = ?", java.math.BigDecimal.class, orderId);
	}

}
