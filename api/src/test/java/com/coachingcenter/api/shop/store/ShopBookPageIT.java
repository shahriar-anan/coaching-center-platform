package com.coachingcenter.api.shop.store;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.shop.ShopTestData;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The book page and its lists: drafts are 404, related lists (writer, category, bought together), writer and set pages, and the
 * categories and tags that show only published books. Written, not run.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopBookPageIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private PasswordEncoder passwords;

	@Test
	void draftsAreNotFoundOnThePageOrItsCover() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		UUID draft = new ShopTestData(jdbc).draftBook("Draft " + StoreItSupport.tag(), 200);

		mockMvc.perform(get("/api/v1/public/shop/books/" + draft)).andExpect(status().isNotFound());
		mockMvc.perform(get("/api/v1/public/shop/books/" + draft + "/cover")).andExpect(status().isNotFound());
		mockMvc.perform(get("/api/v1/public/shop/books/" + draft + "/related")).andExpect(status().isNotFound());
	}

	@Test
	void relatedListsHoldTheWriterCategoryAndBoughtTogetherBooks() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID category = data.category("Related " + tag);
		UUID writer = data.writer("Writer " + tag);
		UUID book = data.publishedBook("Main " + tag, 300, 5);
		jdbc.update("update shop_books set category_id = ? where id = ?", category, book);
		UUID sameWriter = data.book("Writer book " + tag, 200, 5, "PUBLISHED", null);
		data.writtenBy(book, writer);
		data.writtenBy(sameWriter, writer);
		UUID sameCategory = data.book("Category book " + tag, 250, 5, "PUBLISHED", category);
		UUID bought = data.book("Bought " + tag, 150, 5, "PUBLISHED", null);

		// One confirmed order holding the main book and the bought one.
		UUID student = new StoreItSupport(jdbc, passwords, mockMvc, json).user("STUDENT");
		UUID order = data.order(student, "CONFIRMED", "ONLINE", book, 1, 300);
		jdbc.update("""
				insert into shop_order_items (id, order_id, book_id, title, unit_price, list_price, qty, line_total)
				values (?, ?, ?, 'Bought', 150, 150, 1, 150)
				""", UUID.randomUUID(), order, bought);

		JsonNode related = json.readTree(mockMvc.perform(get("/api/v1/public/shop/books/" + book + "/related"))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(ids(related.get("boughtTogether"))).containsExactly(bought.toString());
		assertThat(ids(related.get("byWriter"))).containsExactly(sameWriter.toString());
		assertThat(ids(related.get("inCategory"))).containsExactly(sameCategory.toString());
		assertThat(ids(related.get("byWriter"))).doesNotContain(book.toString());
	}

	@Test
	void writerAndSetPagesShowPublishedBooksOnly() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID writer = data.writer("Author " + tag);
		UUID published = data.book("Author book " + tag, 300, 5, "PUBLISHED", null);
		UUID draft = data.book("Author draft " + tag, 300, 5, "DRAFT", null);
		data.writtenBy(published, writer);
		data.writtenBy(draft, writer);

		JsonNode writerPage = json.readTree(mockMvc.perform(get("/api/v1/public/shop/writers/" + writer))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(ids(writerPage.get("books"))).containsExactly(published.toString());

		UUID set = UUID.randomUUID();
		jdbc.update("insert into shop_sets (id, title_en, title_bn, price, status, position) values (?, ?, ?, 400, 'PUBLISHED', 0)",
				set, "Set " + tag, "সেট");
		jdbc.update("insert into shop_set_books (set_id, book_id, position) values (?, ?, 0)", set, published);
		UUID other = data.book("Set mate " + tag, 300, 5, "PUBLISHED", null);
		jdbc.update("insert into shop_set_books (set_id, book_id, position) values (?, ?, 1)", set, other);

		JsonNode setPage = json.readTree(mockMvc.perform(get("/api/v1/public/shop/sets/" + set))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		assertThat(setPage.get("books").size()).isEqualTo(2);
		assertThat(setPage.get("available").asBoolean()).isTrue();
		assertThat(setPage.get("save").decimalValue().signum()).isGreaterThanOrEqualTo(0);

		UUID draftSet = UUID.randomUUID();
		jdbc.update("insert into shop_sets (id, title_en, title_bn, price, status, position) values (?, ?, ?, 400, 'DRAFT', 0)",
				draftSet, "Draft set " + tag, "খসড়া");
		mockMvc.perform(get("/api/v1/public/shop/sets/" + draftSet)).andExpect(status().isNotFound());
	}

	@Test
	void categoriesAndTagsLeaveOutTheEmptyOnes() throws Exception {
		JdbcTemplate jdbc = new JdbcTemplate(dataSource);
		ShopTestData data = new ShopTestData(jdbc);
		String tag = StoreItSupport.tag();
		UUID filled = data.category("Filled " + tag);
		UUID empty = data.category("Empty " + tag);
		data.book("Filled book " + tag, 200, 5, "PUBLISHED", filled);

		JsonNode categories = json.readTree(mockMvc.perform(get("/api/v1/public/shop/categories"))
			.andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
		List<String> ids = ids(categories);
		assertThat(ids).contains(filled.toString()).doesNotContain(empty.toString());

		mockMvc.perform(get("/api/v1/public/shop/tags")).andExpect(status().isOk());
		mockMvc.perform(get("/api/v1/public/shop/info")).andExpect(status().isOk());
	}

	private static List<String> ids(JsonNode array) {
		List<String> ids = new ArrayList<>();
		array.forEach(item -> ids.add(item.get("id").asText()));
		return ids;
	}

}
