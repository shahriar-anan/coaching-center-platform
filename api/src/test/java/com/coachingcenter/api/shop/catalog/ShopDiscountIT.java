package com.coachingcenter.api.shop.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.learn.LearnTestSupport;
import com.coachingcenter.api.shop.ShopTestData;

/** Discount campaigns: the value and date rules, the MONEY permission, and the count of books covered now. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopDiscountIT extends LearnTestSupport {

	private String masterToken;

	private String systemToken;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
		systemToken = tokenOf(LmsTestData.user(jdbc, "SYSTEM_ADMIN"), Role.SYSTEM_ADMIN);
		data = new ShopTestData(jdbc);
	}

	@Test
	void aPercentAbove90IsRefused() throws Exception {
		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 150, "ALL", null, null, null, true)), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.discountValue"));
	}

	@Test
	void aFixedAmountMustBeAboveZero() throws Exception {
		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("FIXED", 0, "ALL", null, null, null, true)), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.discountValue"));
	}

	@Test
	void datesMustRunForward() throws Exception {
		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 10, "ALL", null, "2026-12-31", "2026-12-01", true)), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.discountDates"));
	}

	@Test
	void aCategoryCampaignNeedsAWholeCategory() throws Exception {
		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 10, "CATEGORY", null, null, null, true)), masterToken)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void aSystemAdminCanCreateADiscountButNotDeleteOne() throws Exception {
		// Created switched off, so a shared test database never keeps a running discount that changes other tests' prices.
		String created = asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 10, "ALL", null, null, null, false)), systemToken)
				.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
		String id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(created).get("id").asText();
		asToken(delete("/api/v1/staff/shop/discounts/" + id), systemToken).andExpect(status().isForbidden());
		asToken(delete("/api/v1/staff/shop/discounts/" + id), masterToken).andExpect(status().isNoContent());
	}

	@Test
	void theCoveredCountIsThePublishedBooksInTheCategoryWhileRunning() throws Exception {
		UUID category = data.category("Discount " + UUID.randomUUID().toString().substring(0, 8));
		data.book("Covered one", 200, null, "PUBLISHED", category);
		data.book("Covered two", 300, null, "PUBLISHED", category);
		data.book("Not yet out", 300, null, "DRAFT", category);

		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 10, "CATEGORY", category, null, null, true)), masterToken)
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.books").value(2));

		asToken(post("/api/v1/staff/shop/discounts").contentType(MediaType.APPLICATION_JSON)
				.content(campaign("PERCENT", 10, "CATEGORY", category, null, null, false)), masterToken)
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.books").value(0));
	}

	/** A campaign body. Dates are days (YYYY-MM-DD) or left out. */
	private String campaign(String kind, int value, String scope, UUID targetId, String startsAt, String endsAt, boolean active)
			throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("title", "Campaign " + UUID.randomUUID().toString().substring(0, 8));
		body.put("kind", kind);
		body.put("value", value);
		body.put("scope", scope);
		body.put("targetId", targetId);
		body.put("bookIds", List.of());
		body.put("startsAt", startsAt);
		body.put("endsAt", endsAt);
		body.put("active", active);
		return json.writeValueAsString(body);
	}

}
