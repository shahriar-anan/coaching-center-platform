package com.coachingcenter.api.shop.orders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.UUID;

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
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.shop.ShopTestData;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The staff overview: the counts move with the orders that need a step, the COD due, and the low stock list (not written to run yet).
 * The database keeps rows between runs, so each check compares with the value taken before the change.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopOverviewIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private String master;

	private UUID buyer;

	@BeforeEach
	void setUp() throws Exception {
		master = ShopOrderTestLogin.token(mockMvc, jdbc, ShopOrderTestLogin.staff(jdbc, passwords, "MASTER_ADMIN"));
		buyer = LmsTestData.user(jdbc, "STUDENT");
	}

	@Test
	void aPlacedOrderIsCountedAsNeedingAStep() throws Exception {
		long before = overview().get("needAction").get("placed").asLong();

		new ShopTestData(jdbc).order(buyer, "PLACED", "COD", new ShopTestData(jdbc).publishedBook("Overview placed " + UUID.randomUUID(), 150, 9),
				1, 150);

		assertThat(overview().get("needAction").get("placed").asLong()).isEqualTo(before + 1);
	}

	@Test
	void theCodDueIsTheTotalOfDeliveredCodOrdersWithoutCash() throws Exception {
		BigDecimal before = overview().get("codDue").decimalValue();

		UUID book = new ShopTestData(jdbc).publishedBook("Overview due " + UUID.randomUUID(), 300, 9);
		new ShopTestData(jdbc).order(buyer, "DELIVERED", "COD", book, 1, 300);

		assertThat(overview().get("codDue").decimalValue()).isEqualByComparingTo(before.add(new BigDecimal("300")));
	}

	@Test
	void aBookAtItsLowLevelIsInTheLowStockList() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Overview low " + UUID.randomUUID(), 120, 1);

		JsonNode lowStock = overview().get("lowStock");
		boolean listed = false;
		for (JsonNode row : lowStock) {
			listed = listed || book.toString().equals(row.get("id").asText());
		}
		assertThat(listed).isTrue();
	}

	private JsonNode overview() throws Exception {
		String body = mockMvc.perform(get("/api/v1/staff/shop/overview").header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		return json.readTree(body);
	}

}
