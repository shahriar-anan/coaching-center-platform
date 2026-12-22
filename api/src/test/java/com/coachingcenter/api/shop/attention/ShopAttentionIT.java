package com.coachingcenter.api.shop.attention;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.learn.LearnTestSupport;
import com.coachingcenter.api.shop.ShopTestData;

import tools.jackson.databind.JsonNode;

/** The sidebar counts: each one moves by exactly the rows the test adds (the database is shared, so the tests compare before and after). */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopAttentionIT extends LearnTestSupport {

	private String masterToken;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
		data = new ShopTestData(jdbc);
	}

	@Test
	void aPlacedOrderRaisesToConfirm() throws Exception {
		long before = counts().get("toConfirm").asLong();
		UUID book = data.publishedBook("Attention " + UUID.randomUUID(), 100, 10);

		data.order(student, "PLACED", "ONLINE", book, 1, 100);

		assertThat(counts().get("toConfirm").asLong()).isEqualTo(before + 1);
	}

	@Test
	void aPaidCancelledOrderWithoutRefundRaisesRefundsDue() throws Exception {
		long before = counts().get("refundsDue").asLong();
		UUID book = data.publishedBook("Refund " + UUID.randomUUID(), 100, 10);

		data.order(student, "CANCELLED", "ONLINE", book, 1, 100);

		assertThat(counts().get("refundsDue").asLong()).isEqualTo(before + 1);
	}

	@Test
	void aPublishedBookAtZeroRaisesOutOfStock() throws Exception {
		long before = counts().get("outOfStock").asLong();

		data.publishedBook("Empty " + UUID.randomUUID(), 100, 0);

		assertThat(counts().get("outOfStock").asLong()).isEqualTo(before + 1);
	}

	@Test
	void aStudentIsRefused() throws Exception {
		asStudent(get("/api/v1/staff/shop/attention")).andExpect(status().isForbidden());
	}

	private JsonNode counts() throws Exception {
		return body(asToken(get("/api/v1/staff/shop/attention"), masterToken).andExpect(status().isOk()));
	}

}
