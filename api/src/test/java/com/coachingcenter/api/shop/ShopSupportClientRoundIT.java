package com.coachingcenter.api.shop;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.ResultActions;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.learn.LearnTestSupport;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * The client round's support rules: LOST stock changes, one-name writers, the five slip and policy settings (round trip and the public
 * policy text). The settings test puts back what it found.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopSupportClientRoundIT extends LearnTestSupport {

	private String masterToken;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
	}

	@Test
	void lostCopiesTakeAwayACountButNeverAPositiveOne() throws Exception {
		UUID book = new ShopTestData(jdbc).publishedBook("Lost " + UUID.randomUUID(), 100, 5);

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(book, -2, "LOST")), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.stockQty").value(3));

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(book, 2, "LOST")), masterToken)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(book, -10, "LOST")), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.stockBelowZero"));
	}

	@Test
	void aWriterWithOnlyABanglaNameIsSavedWithBothColumns() throws Exception {
		String name = "লেখক " + UUID.randomUUID().toString().substring(0, 8);
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("nameBn", name);

		JsonNode saved = body(asToken(post("/api/v1/staff/shop/writers").contentType(MediaType.APPLICATION_JSON)
				.content(json.writeValueAsString(body)), masterToken)
				.andExpect(status().isCreated()));

		assertThat(saved.get("nameEn").asText()).isEqualTo(name);
		assertThat(saved.get("nameBn").asText()).isEqualTo(name);
	}

	@Test
	void aWriterWithNoNameIsRefused() throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("nameEn", " ");
		body.put("nameBn", "");

		asToken(post("/api/v1/staff/shop/writers").contentType(MediaType.APPLICATION_JSON)
				.content(json.writeValueAsString(body)), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.writerNameMissing"));
	}

	@Test
	void theSlipSenderAndRefundPolicyRoundTripAndThePolicyIsPublicOnlyWhenSet() throws Exception {
		JsonNode original = body(asToken(get("/api/v1/staff/shop/settings"), masterToken).andExpect(status().isOk()));
		try {
			ObjectNode edited = ((ObjectNode) original).deepCopy();
			edited.put("slipSenderName", "Round Test Bookstore");
			edited.put("slipSenderPhone", "01700000000");
			edited.put("slipSenderAddress", "Test address, Rajshahi");
			edited.put("refundPolicyEn", "Books can be returned within seven days.");
			edited.put("refundPolicyBn", "সাত দিনের মধ্যে বই ফেরত দেওয়া যাবে।");
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(edited)), masterToken)
					.andExpect(status().isOk());

			asToken(get("/api/v1/staff/shop/settings"), masterToken)
					.andExpect(status().isOk())
					.andExpect(jsonPath("$.slipSenderName").value("Round Test Bookstore"))
					.andExpect(jsonPath("$.slipSenderPhone").value("01700000000"))
					.andExpect(jsonPath("$.slipSenderAddress").value("Test address, Rajshahi"))
					.andExpect(jsonPath("$.refundPolicyEn").value("Books can be returned within seven days."));

			asAnonymous().andExpect(status().isOk())
					.andExpect(jsonPath("$.refundPolicyEn").value("Books can be returned within seven days."));

			edited.put("refundPolicyEn", "");
			edited.put("refundPolicyBn", "");
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(edited)), masterToken)
					.andExpect(status().isOk());

			asAnonymous().andExpect(status().isOk())
					.andExpect(jsonPath("$.refundPolicyEn").doesNotExist());
		}
		finally {
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(original)), masterToken);
		}
	}

	@Test
	void freeDeliveryFromIsSavedReadBackAndCleared() throws Exception {
		JsonNode original = body(asToken(get("/api/v1/staff/shop/settings"), masterToken).andExpect(status().isOk()));
		try {
			ObjectNode edited = ((ObjectNode) original).deepCopy();
			edited.put("freeFrom", 1000);
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(edited)), masterToken)
					.andExpect(status().isOk())
					.andExpect(jsonPath("$.freeFrom").value(1000));
			asToken(get("/api/v1/staff/shop/settings"), masterToken).andExpect(jsonPath("$.freeFrom").value(1000));

			edited.putNull("freeFrom");
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(edited)), masterToken)
					.andExpect(status().isOk());
			asToken(get("/api/v1/staff/shop/settings"), masterToken).andExpect(jsonPath("$.freeFrom").doesNotExist());
		}
		finally {
			asToken(put("/api/v1/staff/shop/settings").contentType(MediaType.APPLICATION_JSON)
					.content(json.writeValueAsString(original)), masterToken);
		}
	}

	/** The public bookstore info, with no sign-in. */
	private ResultActions asAnonymous() throws Exception {
		return mockMvc.perform(get("/api/v1/public/shop/info"));
	}

	private String adjust(UUID bookId, int delta, String reason) throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("bookId", bookId.toString());
		body.put("delta", delta);
		body.put("reason", reason);
		body.put("note", "Test");
		return json.writeValueAsString(body);
	}

}
