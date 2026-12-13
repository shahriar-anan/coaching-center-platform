package com.coachingcenter.api.shop.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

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

import tools.jackson.databind.JsonNode;

/** The catalogue's staff rules: drafts, publishing needs PUBLISH and a price and a category, prices of a published book need MONEY, and delete is soft. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopCatalogStaffIT extends LearnTestSupport {

	private UUID system;

	private String masterToken;

	private String systemToken;

	private ShopTestData data;

	@BeforeEach
	void setUp() {
		setUpUsers();
		system = LmsTestData.user(jdbc, "SYSTEM_ADMIN");
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
		systemToken = tokenOf(system, Role.SYSTEM_ADMIN);
		data = new ShopTestData(jdbc);
	}

	@Test
	void aDraftNeedsAPriceAndACategoryBeforeItIsPublished() throws Exception {
		JsonNode draft = create(masterToken, bookBody("Draft " + suffix(), 0, null));
		assertThat(draft.get("status").asText()).isEqualTo("DRAFT");
		String id = draft.get("id").asText();

		asToken(post("/api/v1/staff/shop/books/" + id + "/publish"), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("SHOP_REFUSED"))
				.andExpect(jsonPath("$.message").value("shopErrors.publishNeedsPrice"));

		UUID category = data.category("Law " + suffix());
		update(masterToken, id, bookBody("Draft " + suffix(), 150, category));
		asToken(post("/api/v1/staff/shop/books/" + id + "/publish"), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("PUBLISHED"));
	}

	@Test
	void aSystemAdminCannotPublishAndCannotChangeAPublishedPrice() throws Exception {
		UUID category = data.category("Law " + suffix());
		String id = create(masterToken, bookBody("Shelf " + suffix(), 200, category)).get("id").asText();
		asToken(post("/api/v1/staff/shop/books/" + id + "/publish"), masterToken).andExpect(status().isOk());

		asToken(post("/api/v1/staff/shop/books/" + id + "/publish"), systemToken).andExpect(status().isForbidden());
		asToken(post("/api/v1/staff/shop/books/" + id + "/hide"), systemToken).andExpect(status().isForbidden());
		asToken(put("/api/v1/staff/shop/books/" + id).contentType(MediaType.APPLICATION_JSON)
				.content(bookBody("Shelf " + suffix(), 250, category)), systemToken).andExpect(status().isForbidden());
	}

	@Test
	void aSystemAdminCanCreateAndEditADraft() throws Exception {
		JsonNode draft = create(systemToken, bookBody("Draft by system " + suffix(), 90, null));
		assertThat(draft.get("status").asText()).isEqualTo("DRAFT");
		update(systemToken, draft.get("id").asText(), bookBody("Renamed " + suffix(), 95, null));
	}

	@Test
	void deleteIsSoft() throws Exception {
		String id = create(masterToken, bookBody("Gone " + suffix(), 50, null)).get("id").asText();

		asToken(delete("/api/v1/staff/shop/books/" + id), masterToken).andExpect(status().isNoContent());
		asToken(get("/api/v1/staff/shop/books/" + id), masterToken).andExpect(status().isNotFound());

		Boolean deleted = jdbc.queryForObject("select deleted_at is not null from shop_books where id = ?", Boolean.class, UUID.fromString(id));
		assertThat(deleted).isTrue();
	}

	@Test
	void theListFindsADraftByTitle() throws Exception {
		String title = "Findable " + suffix();
		create(masterToken, bookBody(title, 40, null));

		asToken(get("/api/v1/staff/shop/books").param("q", title), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.total").value(1));
	}

	private JsonNode create(String token, String body) throws Exception {
		return body(asToken(post("/api/v1/staff/shop/books").contentType(MediaType.APPLICATION_JSON).content(body), token)
				.andExpect(status().isCreated()));
	}

	private void update(String token, String id, String body) throws Exception {
		asToken(put("/api/v1/staff/shop/books/" + id).contentType(MediaType.APPLICATION_JSON).content(body), token)
				.andExpect(status().isOk());
	}

	/** A book body with the fields the editor always sends; the count is off and the book is in stock by hand. */
	private String bookBody(String title, int listPrice, UUID categoryId) throws Exception {
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("title", title);
		body.put("language", "BN");
		body.put("categoryId", categoryId);
		body.put("writerIds", List.of());
		body.put("tagIds", List.of());
		body.put("listPrice", listPrice);
		body.put("stockCounted", false);
		body.put("manualInStock", true);
		body.put("own", false);
		return json.writeValueAsString(body);
	}

	private static String suffix() {
		return UUID.randomUUID().toString().substring(0, 8);
	}

}
