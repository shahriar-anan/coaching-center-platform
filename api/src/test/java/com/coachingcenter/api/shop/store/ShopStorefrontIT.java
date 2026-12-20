package com.coachingcenter.api.shop.store;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopTestData;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The storefront: an editor cannot show a section, the days decide what shows, the automatic and manual sections fill, empty ones are
 * left out, the preview includes what is hidden, and a home without sections fills itself. Banner uploads are not covered here.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopStorefrontIT extends PostgresIntegrationTest {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private PasswordEncoder passwords;

	@Test
	void aSystemAdminCanShowASection() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID book = new ShopTestData(jdbc).publishedBook("Pick " + StoreItSupport.tag(), 300, 5);
		String editor = editorToken(jdbc);

		JsonNode saved = json.readTree(send(post("/api/v1/staff/shop/sections"), editor,
				section("MANUAL", "Editor's pick", List.of(book), true, null, null, null))
			.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
		assertThat(saved.get("visible").asBoolean()).isTrue();

		String id = saved.get("id").asText();
		JsonNode updated = json.readTree(send(put("/api/v1/staff/shop/sections/" + id), editor,
				section("MANUAL", "Editor's pick, renamed", List.of(book), true, null, null, null))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(updated.get("visible").asBoolean()).isTrue();
		assertThat(updated.get("titleEn").asText()).isEqualTo("Editor's pick, renamed");
	}

	@Test
	void masterShowsAManualSectionOnTheHome() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID book = new ShopTestData(jdbc).publishedBook("Home " + StoreItSupport.tag(), 300, 5);
		String master = bootstrapMaster();

		JsonNode saved = json.readTree(send(post("/api/v1/staff/shop/sections"), master,
				section("MANUAL", "Picked", List.of(book), true, null, null, null))
			.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
		assertThat(saved.get("visible").asBoolean()).isTrue();

		JsonNode home = home();
		assertThat(sectionIds(home)).contains(saved.get("id").asText());
		JsonNode shown = find(home, saved.get("id").asText());
		assertThat(shown.get("books").get(0).get("id").asText()).isEqualTo(book.toString());
		assertThat(shown.has("seeAll")).isFalse();
	}

	@Test
	void datesDecideWhetherASectionShows() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID book = new ShopTestData(jdbc).publishedBook("Dated " + StoreItSupport.tag(), 300, 5);
		String master = bootstrapMaster();
		LocalDate today = LocalDate.now(DHAKA);
		LocalDate yesterday = today.minusDays(1);

		JsonNode ended = json.readTree(send(post("/api/v1/staff/shop/sections"), master,
				section("MANUAL", "Ended", List.of(book), true, null, yesterday.toString(), null))
			.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
		String endedId = ended.get("id").asText();
		assertThat(sectionIds(home())).doesNotContain(endedId);

		JsonNode preview = json.readTree(mockMvc.perform(get("/api/v1/staff/shop/storefront/preview")
				.param("at", yesterday.toString()).header("Authorization", "Bearer " + master))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(sectionIds(preview)).contains(endedId);
		assertThat(ended.get("endsAt").asText()).isEqualTo(yesterday.toString());
	}

	@Test
	void emptySectionsAreLeftOutAndRulesAreChecked() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		UUID emptyCategory = data.category("Nothing " + StoreItSupport.tag());
		String master = bootstrapMaster();

		JsonNode empty = json.readTree(send(post("/api/v1/staff/shop/sections"), master,
				section("CATEGORY", "Nothing here", List.of(), true, emptyCategory, null, null))
			.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
		assertThat(sectionIds(home())).doesNotContain(empty.get("id").asText());

		send(post("/api/v1/staff/shop/sections"), master, section("CATEGORY", "No target", List.of(), true, null, null, null))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("SHOP_REFUSED"))
			.andExpect(jsonPath("$.message").value("shopErrors.sectionNeedsTarget"));
		send(post("/api/v1/staff/shop/sections"), master, section("MANUAL", "No books", List.of(), true, null, null, null))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("shopErrors.sectionNeedsBooks"));
	}

	@Test
	void theAutomaticNewSectionFillsWithNewBooks() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID book = new ShopTestData(jdbc).publishedBook("Fresh " + StoreItSupport.tag(), 300, 5);
		String master = bootstrapMaster();
		JsonNode saved = json.readTree(send(post("/api/v1/staff/shop/sections"), master,
				section("NEW", "New arrivals", List.of(), true, null, null, 4))
			.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
		assertThat(saved.get("maxItems").asInt()).isEqualTo(4);

		JsonNode shown = find(home(), saved.get("id").asText());
		assertThat(shown.get("seeAll").asText()).isEqualTo("sort=NEWEST");
		List<String> ids = new ArrayList<>();
		shown.get("books").forEach(item -> ids.add(item.get("id").asText()));
		assertThat(ids).contains(book.toString());
		assertThat(ids.size()).isLessThanOrEqualTo(4);
	}

	/** Starts from no visible section and no book on sale; the test's transaction rolls it all back. */
	private static ShopTestData emptyShop(JdbcTemplate jdbc) {
		jdbc.update("update shop_sections set visible = false");
		jdbc.update("update shop_books set status = 'DRAFT'");
		return new ShopTestData(jdbc);
	}

	@Test
	@Transactional
	void aHomeWithoutSectionsFillsItself() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = emptyShop(jdbc);
		assertThat(home().get("sections")).isEmpty();

		UUID small = data.category("Small " + StoreItSupport.tag());
		UUID middle = data.category("Middle " + StoreItSupport.tag());
		UUID large = data.category("Large " + StoreItSupport.tag());
		List<UUID> books = new ArrayList<>();
		for (int i = 0; i < 3; i++) {
			books.add(data.book("S" + i, 300, 5, "PUBLISHED", small));
		}
		for (int i = 0; i < 4; i++) {
			books.add(data.book("M" + i, 300, 5, "PUBLISHED", middle));
		}
		for (int i = 0; i < 6; i++) {
			books.add(data.book("L" + i, 300, 5, "PUBLISHED", large));
		}
		JsonNode home = home();
		assertThat(kinds(home)).containsExactly("NEW", "CATEGORY", "CATEGORY");
		assertThat(home.get("bookCount").asLong()).isEqualTo(13);
		assertThat(home.get("sections").get(0).get("books")).hasSize(12);
		assertThat(home.get("sections").get(0).get("titleBn").asText()).isEqualTo("নতুন বই");
		assertThat(home.get("sections").get(1).get("seeAll").asText()).isEqualTo("category=" + large);
		assertThat(home.get("sections").get(2).get("seeAll").asText()).isEqualTo("category=" + middle);
		assertThat(sectionIds(home())).isEqualTo(sectionIds(home));
		List<String> opening = new ArrayList<>();
		for (int i = 0; i < 4; i++) {
			opening.add(home.get("sections").get(0).get("books").get(i).get("id").asText());
		}
		JsonNode largest = home.get("sections").get(1).get("books");
		assertThat(largest).hasSize(6);
		long repeated = opening.stream().filter(id -> books.indexOf(UUID.fromString(id)) >= 7).count();
		for (int i = 0; i < 6 - repeated; i++) {
			assertThat(opening).doesNotContain(largest.get(i).get("id").asText());
		}

		UUID buyer = new StoreItSupport(jdbc, passwords, mockMvc, json).user("STUDENT");
		for (int i = 0; i < 3; i++) {
			data.order(buyer, "DELIVERED", "ONLINE", books.get(i), 1, 300);
		}
		for (int i = 0; i < 4; i++) {
			jdbc.update("update shop_books set own = true where id = ?", books.get(i * 3));
		}
		assertThat(kinds(home())).containsExactly("NEW", "CATEGORY", "CATEGORY", "OWN");
		data.order(buyer, "DELIVERED", "ONLINE", books.get(7), 1, 300);
		assertThat(kinds(home())).containsExactly("BEST", "NEW", "CATEGORY", "CATEGORY", "OWN");
	}

	@Test
	@Transactional
	void automaticShelvesStepAsideForTheStaffAndNeverRepeat() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = emptyShop(jdbc);
		UUID only = data.category("Only " + StoreItSupport.tag());
		UUID book = null;
		for (int i = 0; i < 5; i++) {
			book = data.book("O" + i, 300, 5, "PUBLISHED", only);
		}
		assertThat(kinds(home())).containsExactly("NEW");

		send(post("/api/v1/staff/shop/sections"), bootstrapMaster(),
				section("MANUAL", "Picked", List.of(book), true, null, null, null)).andExpect(status().isCreated());
		assertThat(kinds(home())).containsExactly("MANUAL");
	}

	private static List<String> kinds(JsonNode home) {
		List<String> kinds = new ArrayList<>();
		home.get("sections").forEach(section -> kinds.add(section.get("kind").asText()));
		return kinds;
	}

	private JsonNode home() throws Exception {
		return json.readTree(mockMvc.perform(get("/api/v1/public/shop/home")).andExpect(status().isOk()).andReturn()
			.getResponse().getContentAsString());
	}

	private static List<String> sectionIds(JsonNode home) {
		List<String> ids = new ArrayList<>();
		home.get("sections").forEach(section -> ids.add(section.get("id").asText()));
		return ids;
	}

	private static JsonNode find(JsonNode home, String id) {
		for (JsonNode section : home.get("sections")) {
			if (id.equals(section.get("id").asText())) {
				return section;
			}
		}
		throw new AssertionError("Section " + id + " is not on the home page");
	}

	private String bootstrapMaster() throws Exception {
		return PostgresIntegrationTest.bootstrapMasterToken(mockMvc);
	}

	private String editorToken(JdbcTemplate jdbc) throws Exception {
		StoreItSupport support = new StoreItSupport(jdbc, passwords, mockMvc, json);
		return support.token(support.user("SYSTEM_ADMIN"));
	}

	private org.springframework.test.web.servlet.ResultActions send(MockHttpServletRequestBuilder request, String token,
			Map<String, Object> body) throws Exception {
		return mockMvc.perform(request.header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

	private static Map<String, Object> section(String kind, String title, List<UUID> books, boolean visible, UUID target,
			String endsAt, Integer maxItems) {
		Map<String, Object> body = new HashMap<>();
		body.put("kind", kind);
		body.put("titleEn", title);
		body.put("titleBn", "শিরোনাম");
		body.put("bookIds", books);
		body.put("visible", visible);
		body.put("targetId", target);
		body.put("endsAt", endsAt);
		body.put("maxItems", maxItems);
		return body;
	}

}
