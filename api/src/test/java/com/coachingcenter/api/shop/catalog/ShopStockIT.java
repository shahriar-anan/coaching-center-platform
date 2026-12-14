package com.coachingcenter.api.shop.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import com.coachingcenter.api.lms.learn.LearnTestSupport;
import com.coachingcenter.api.shop.ShopTestData;

/** A counted book starts with a START move; adjustments keep the count at zero or more; a book without a count has the in or out flag. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopStockIT extends LearnTestSupport {

	private String masterToken;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
	}

	@Test
	void aCountStartsAdjustsAndRefusesGoingBelowZero() throws Exception {
		String id = book(true, 5, true);

		asToken(get("/api/v1/staff/shop/stock/moves").param("bookId", id), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.items[0].reason").value("START"))
				.andExpect(jsonPath("$.items[0].after").value(5));

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(id, 3, "RECEIVED")), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.stockQty").value(8));

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(id, -10, "DAMAGED")), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.stockBelowZero"));
	}

	@Test
	void aBookWithoutACountCannotBeAdjustedButHasAFlag() throws Exception {
		String id = book(false, null, true);

		asToken(post("/api/v1/staff/shop/stock/adjust").contentType(MediaType.APPLICATION_JSON)
				.content(adjust(id, 2, "RECEIVED")), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.notCounted"));

		asToken(put("/api/v1/staff/shop/stock/" + id + "/manual").contentType(MediaType.APPLICATION_JSON)
				.content("{\"inStock\":false}"), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.availability").value("OUT_OF_STOCK"));
	}

	@Test
	void theFlagIsRefusedForACountedBook() throws Exception {
		String id = book(true, 4, true);

		asToken(put("/api/v1/staff/shop/stock/" + id + "/manual").contentType(MediaType.APPLICATION_JSON)
				.content("{\"inStock\":false}"), masterToken)
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void theLowListShowsAPublishedCountAtItsLevel() throws Exception {
		String id = book(true, 2, true);
		asToken(post("/api/v1/staff/shop/books/" + id + "/publish"), masterToken).andExpect(status().isOk());

		asToken(get("/api/v1/staff/shop/stock/low"), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$[?(@.id == '" + id + "' && @.availability == 'LOW')]").exists());
	}

	/** A draft book, with or without a count of {@code count} copies, and with its in or out flag. */
	private String book(boolean counted, Integer count, boolean manualIn) throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("title", "Stock " + UUID.randomUUID().toString().substring(0, 8));
		body.put("language", "BN");
		body.put("categoryId", new ShopTestData(jdbc).category("Stock " + UUID.randomUUID().toString().substring(0, 8)));
		body.put("writerIds", List.of());
		body.put("tagIds", List.of());
		body.put("listPrice", 100);
		body.put("stockCounted", counted);
		body.put("stockQty", count);
		body.put("manualInStock", manualIn);
		body.put("own", false);
		String response = asToken(post("/api/v1/staff/shop/books").contentType(MediaType.APPLICATION_JSON)
				.content(json.writeValueAsString(body)), masterToken)
				.andExpect(status().isCreated())
				.andReturn().getResponse().getContentAsString();
		return json.readTree(response).get("id").asText();
	}

	private String adjust(String bookId, int delta, String reason) throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("bookId", bookId);
		body.put("delta", delta);
		body.put("reason", reason);
		body.put("note", "Test");
		return json.writeValueAsString(body);
	}

}
