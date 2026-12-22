package com.coachingcenter.api.shop.offline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.time.LocalDate;
import java.time.ZoneId;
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
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopTestData;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * Client round, offline sales (brief A1): the whole-sale discount, the courier block, returns and refunds, cancel after a return, the
 * written-off copies, the Master Admin's delete with its snapshot, and the refund in Finance. The sign-in helper is copied from
 * {@code ShopOrderTestLogin} (package-private there). Each check compares with the value taken before the change, as the database keeps
 * rows between runs.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class OfflineSaleClientRoundIT extends PostgresIntegrationTest {

	private static final String PASSWORD = "password1";

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private String master;

	@BeforeEach
	void setUp() throws Exception {
		master = token(staffAccount("MASTER_ADMIN"));
	}

	@Test
	void aPercentDiscountOnTheWholeSaleGivesTheTotal() throws Exception {
		UUID a = book("Round percent A", 300, 9);
		UUID b = book("Round percent B", 250, 9);
		UUID c = book("Round percent C", 200, 9);

		MvcResult sold = send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300) + "," + line(b, 1, 250) + "," + line(c, 1, 200),
					"{\"kind\":\"PERCENT\",\"value\":10}", null)));

		assertThat(sold.getResponse().getStatus()).isEqualTo(200);
		JsonNode body = readBody(sold);
		assertThat(body.get("subtotal").decimalValue()).isEqualByComparingTo("750");
		assertThat(body.get("saleDiscount").decimalValue()).isEqualByComparingTo("75");
		assertThat(body.get("total").decimalValue()).isEqualByComparingTo("675");
		assertThat(body.get("saleDiscountPercent").decimalValue()).isEqualByComparingTo("10");
		assertThat(body.get("status").asText()).isEqualTo("ACTIVE");
	}

	@Test
	void aNewTotalSetsTheDiscountAsTheDifference() throws Exception {
		UUID a = book("Round total A", 300, 9);
		UUID b = book("Round total B", 250, 9);
		UUID c = book("Round total C", 200, 9);

		MvcResult sold = send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300) + "," + line(b, 1, 250) + "," + line(c, 1, 200),
					"{\"kind\":\"TOTAL\",\"value\":700}", null)));

		assertThat(sold.getResponse().getStatus()).isEqualTo(200);
		JsonNode body = readBody(sold);
		assertThat(body.get("saleDiscount").decimalValue()).isEqualByComparingTo("50");
		assertThat(body.get("total").decimalValue()).isEqualByComparingTo("700");
	}

	@Test
	void aDiscountAboveTheSubtotalIsRefused() throws Exception {
		UUID a = book("Round too high", 750, 9);

		MvcResult sold = send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 750), "{\"kind\":\"AMOUNT\",\"value\":800}", null)));

		assertThat(sold.getResponse().getStatus()).isEqualTo(409);
		assertThat(sold.getResponse().getContentAsString()).contains("shopErrors.discountTooHigh");
	}

	@Test
	void aCourierBlockWithoutACollectAmountIsRefused() throws Exception {
		UUID a = book("Round courier missing", 300, 9);

		MvcResult sold = send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300), null, courierJson(null))));

		assertThat(sold.getResponse().getStatus()).isEqualTo(409);
		assertThat(sold.getResponse().getContentAsString()).contains("shopErrors.courierMissing");
	}

	@Test
	void aCourierSaleShowsTheCourierAndItsWeight() throws Exception {
		UUID a = book("Round courier weight", 300, 9);
		jdbc.update("update shop_books set weight_grams = 400 where id = ?", a);

		MvcResult sold = send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 2, 300), null, courierJson(600))));

		assertThat(sold.getResponse().getStatus()).isEqualTo(200);
		JsonNode courier = readBody(sold).get("courier");
		assertThat(courier.get("name").asText()).isEqualTo("Round Buyer");
		assertThat(courier.get("collectAmount").decimalValue()).isEqualByComparingTo("600");
		assertThat(courier.get("weightGrams").asInt()).isEqualTo(800);
	}

	@Test
	void aPartialReturnRestocksAndSetsTheStatus() throws Exception {
		UUID a = book("Round return", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 3, 100), null, null))));
		UUID sold = UUID.fromString(sale.get("id").asText());
		UUID lineId = UUID.fromString(sale.get("lines").get(0).get("id").asText());
		int before = stock(a);

		MvcResult returned = send(post("/api/v1/staff/shop/offline-sales/" + sold + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[{\"lineId\":\"" + lineId + "\",\"qty\":1,\"restock\":true}],\"reason\":\"CUSTOMER_RETURNED\","
					+ "\"refundAmount\":100,\"refundMethod\":\"CASH\",\"refundedOn\":\"" + today() + "\"}"));

		assertThat(returned.getResponse().getStatus()).isEqualTo(200);
		assertThat(stock(a)).isEqualTo(before + 1);
		JsonNode body = readBody(returned);
		assertThat(body.get("status").asText()).isEqualTo("PARTLY_RETURNED");
		assertThat(body.get("lines").get(0).get("returnedQty").asInt()).isEqualTo(1);

		MvcResult tooMany = send(post("/api/v1/staff/shop/offline-sales/" + sold + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[{\"lineId\":\"" + lineId + "\",\"qty\":3,\"restock\":true}],\"reason\":\"OTHER\",\"note\":\"Check\","
					+ "\"refundAmount\":0,\"refundedOn\":\"" + today() + "\"}"));
		assertThat(tooMany.getResponse().getStatus()).isEqualTo(409);
		assertThat(tooMany.getResponse().getContentAsString()).contains("shopErrors.returnTooMany");
	}

	@Test
	void aRefundAboveTheTotalIsRefused() throws Exception {
		UUID a = book("Round refund high", 300, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300), null, null))));

		MvcResult refused = send(post("/api/v1/staff/shop/offline-sales/" + sale.get("id").asText() + "/returns")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[],\"reason\":\"CUSTOMER_RETURNED\",\"refundAmount\":400,\"refundMethod\":\"CASH\","
					+ "\"refundedOn\":\"" + today() + "\"}"));

		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		assertThat(refused.getResponse().getContentAsString()).contains("shopErrors.refundTooHigh");
	}

	@Test
	void aCancelledSaleCannotBeReturned() throws Exception {
		UUID a = book("Round cancelled", 300, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300), null, null))));
		String id = sale.get("id").asText();
		send(post("/api/v1/staff/shop/offline-sales/" + id + "/void").contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\":\"Test cancel\"}"));

		MvcResult refused = send(post("/api/v1/staff/shop/offline-sales/" + id + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[],\"reason\":\"OTHER\",\"note\":\"Late\",\"refundAmount\":100,\"refundMethod\":\"CASH\","
					+ "\"refundedOn\":\"" + today() + "\"}"));

		assertThat(refused.getResponse().getStatus()).isEqualTo(409);
		assertThat(refused.getResponse().getContentAsString()).contains("shopErrors.returnCancelled");
	}

	@Test
	void cancellingAfterAPartialReturnGivesBackOnlyTheRest() throws Exception {
		UUID a = book("Round cancel rest", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 3, 100), null, null))));
		String id = sale.get("id").asText();
		String lineId = sale.get("lines").get(0).get("id").asText();
		int before = stock(a) + 3;

		send(post("/api/v1/staff/shop/offline-sales/" + id + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[{\"lineId\":\"" + lineId + "\",\"qty\":1,\"restock\":true}],\"reason\":\"CUSTOMER_RETURNED\","
					+ "\"refundAmount\":0,\"refundedOn\":\"" + today() + "\"}"));
		send(post("/api/v1/staff/shop/offline-sales/" + id + "/void").contentType(MediaType.APPLICATION_JSON)
			.content("{\"reason\":\"Test cancel\"}"));

		assertThat(stock(a)).isEqualTo(before);
	}

	@Test
	void aWrittenOffReturnLeavesTheCountAndTwoHistoryLines() throws Exception {
		UUID a = book("Round written off", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 3, 100), null, null))));
		String id = sale.get("id").asText();
		String lineId = sale.get("lines").get(0).get("id").asText();
		int before = stock(a);

		send(post("/api/v1/staff/shop/offline-sales/" + id + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[{\"lineId\":\"" + lineId + "\",\"qty\":1,\"restock\":false}],\"reason\":\"DAMAGED\","
					+ "\"refundAmount\":0,\"refundedOn\":\"" + today() + "\"}"));

		assertThat(stock(a)).isEqualTo(before);
		Integer linked = jdbc.queryForObject("select count(*) from shop_stock_moves where offline_sale_id = ? and book_id = ?"
				+ " and reason = 'OFFLINE_RETURN' and delta = 1", Integer.class, UUID.fromString(id), a);
		Integer damaged = jdbc.queryForObject("select count(*) from shop_stock_moves where book_id = ? and reason = 'DAMAGED'"
				+ " and delta = -1 and offline_sale_id is null", Integer.class, a);
		assertThat(linked).isEqualTo(1);
		assertThat(damaged).isGreaterThanOrEqualTo(1);
	}

	@Test
	void aDeleteWithRestockGivesTheCopiesBackAndKeepsASnapshot() throws Exception {
		UUID a = book("Round delete restock", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 2, 100), null, null))));
		UUID id = UUID.fromString(sale.get("id").asText());
		int before = stock(a) + 2;

		JsonNode preview = readBody(send(get("/api/v1/staff/shop/offline-sales/" + id + "/delete-preview")));
		assertThat(preview.get("copies").get(0).get("qty").asInt()).isEqualTo(2);

		MvcResult deleted = send(delete("/api/v1/staff/shop/offline-sales/" + id + "?restock=true"));
		assertThat(deleted.getResponse().getStatus()).isEqualTo(204);
		assertThat(stock(a)).isEqualTo(before);
		Integer sales = jdbc.queryForObject("select count(*) from shop_offline_sales where id = ?", Integer.class, id);
		Integer snapshots = jdbc.queryForObject("select count(*) from shop_deleted_records where record_id = ? and stock_returned", Integer.class, id);
		Integer unlinked = jdbc.queryForObject("select count(*) from shop_stock_moves where book_id = ? and reason = 'SALE_DELETED'"
				+ " and offline_sale_id is null", Integer.class, a);
		assertThat(sales).isZero();
		assertThat(snapshots).isEqualTo(1);
		assertThat(unlinked).isGreaterThanOrEqualTo(1);
	}

	@Test
	void aDeleteWithoutRestockLeavesTheCountAndWritesAZeroLine() throws Exception {
		UUID a = book("Round delete keep", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 2, 100), null, null))));
		UUID id = UUID.fromString(sale.get("id").asText());
		int before = stock(a);

		MvcResult deleted = send(delete("/api/v1/staff/shop/offline-sales/" + id + "?restock=false"));

		assertThat(deleted.getResponse().getStatus()).isEqualTo(204);
		assertThat(stock(a)).isEqualTo(before);
		Integer zeroLines = jdbc.queryForObject("select count(*) from shop_stock_moves where book_id = ? and reason = 'SALE_DELETED'"
				+ " and delta = 0 and note like '%copies not returned'", Integer.class, a);
		assertThat(zeroLines).isGreaterThanOrEqualTo(1);
	}

	@Test
	void aSystemAdminCannotDeleteASale() throws Exception {
		UUID a = book("Round delete denied", 100, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 100), null, null))));
		String systemToken = token(staffAccount("SYSTEM_ADMIN"));
		String path = "/api/v1/staff/shop/offline-sales/" + sale.get("id").asText();

		MvcResult preview = mockMvc.perform(get(path + "/delete-preview").header("Authorization", "Bearer " + systemToken)).andReturn();
		MvcResult deleted = mockMvc.perform(delete(path + "?restock=true").header("Authorization", "Bearer " + systemToken)).andReturn();

		assertThat(preview.getResponse().getStatus()).isEqualTo(403);
		assertThat(deleted.getResponse().getStatus()).isEqualTo(403);
	}

	@Test
	void aRefundOnAnOfflineSaleAppearsInFinanceAsAnExpense() throws Exception {
		UUID a = book("Round finance refund", 300, 9);
		JsonNode sale = readBody(send(post("/api/v1/staff/shop/offline-sales").contentType(MediaType.APPLICATION_JSON)
			.content(saleJson(line(a, 1, 300), null, null))));
		send(post("/api/v1/staff/shop/offline-sales/" + sale.get("id").asText() + "/returns").contentType(MediaType.APPLICATION_JSON)
			.content("{\"lines\":[],\"reason\":\"OTHER\",\"note\":\"Refund only\",\"refundAmount\":120,\"refundMethod\":\"BKASH\","
					+ "\"refundedOn\":\"" + today() + "\"}"));

		JsonNode entries = readBody(send(get("/api/v1/finance/entries?from=" + today() + "&to=" + today()
				+ "&sources=OFFLINE_BOOK_REFUNDS")));
		boolean listed = false;
		for (JsonNode item : entries.get("items")) {
			listed = listed || "OFFLINE_BOOK_REFUNDS".equals(item.get("source").asText());
		}
		assertThat(listed).isTrue();
	}

	// ---- helpers ----------------------------------------------------------------------------------------------------------

	private UUID book(String title, int price, int stock) {
		return new ShopTestData(jdbc).publishedBook(title + " " + UUID.randomUUID(), price, stock);
	}

	private int stock(UUID book) {
		Integer count = jdbc.queryForObject("select stock_qty from shop_books where id = ?", Integer.class, book);
		return count == null ? 0 : count;
	}

	private static String today() {
		return LocalDate.now(DHAKA).toString();
	}

	private static String line(UUID book, int qty, int unitPrice) {
		return "{\"bookId\":\"" + book + "\",\"qty\":" + qty + ",\"unitPrice\":" + unitPrice + "}";
	}

	private static String courierJson(Integer collect) {
		return "{\"name\":\"Round Buyer\",\"phone\":\"01700000000\",\"district\":\"Rajshahi\",\"area\":\"Motihar\","
				+ "\"addressLine\":\"Test road 1\"" + (collect == null ? "" : ",\"collectAmount\":" + collect) + "}";
	}

	private static String saleJson(String lines, String discount, String courier) {
		return "{\"soldOn\":\"" + today() + "\",\"buyerName\":\"Round Buyer\",\"buyerPhone\":\"01700000000\","
				+ "\"paymentMethod\":\"CASH\",\"lines\":[" + lines + "]"
				+ (discount == null ? "" : ",\"saleDiscount\":" + discount)
				+ (courier == null ? "" : ",\"courier\":" + courier) + "}";
	}

	/** Sends a request as the Master Admin. */
	private MvcResult send(MockHttpServletRequestBuilder request) throws Exception {
		return mockMvc.perform(request.header("Authorization", "Bearer " + master)).andReturn();
	}

	private JsonNode readBody(MvcResult result) throws Exception {
		return json.readTree(result.getResponse().getContentAsString());
	}

	/** A new active staff account with the role and an admin profile, so it has a name on the staff pages. */
	private UUID staffAccount(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, "+88016" + digits, id + "@offline-test.example.com", passwords.encode(PASSWORD), role);
		jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Offline Test Staff')", id);
		return id;
	}

	/** The bearer token of the account, from the login route. */
	private String token(UUID userId) throws Exception {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, userId);
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"identifier\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andReturn();
		String body = result.getResponse().getContentAsString();
		String marker = "\"accessToken\":\"";
		int start = body.indexOf(marker) + marker.length();
		return body.substring(start, body.indexOf('"', start));
	}

}
