package com.coachingcenter.api.shop.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.learn.LearnTestSupport;

import tools.jackson.databind.JsonNode;

/** The CSV import: a file with one bad row cannot be committed; a good file creates drafts and the writers and category it names. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.shop.enabled=true")
class ShopImportIT extends LearnTestSupport {

	private static final String HEADER = "id,title,subtitle,writers,category,tags,publisher,language,edition,year,pages,isbn,"
			+ "updated_upto,list_price,sale_price,student_price,stock,own,aliases,description\n";

	private String masterToken;

	@BeforeEach
	void setUp() {
		setUpUsers();
		masterToken = tokenOf(admin, Role.MASTER_ADMIN);
	}

	@Test
	void aFileWithABadRowCannotBeCommitted() throws Exception {
		String writer = "Writer " + suffix();
		String csv = HEADER + "," + "Good " + suffix() + ",,\"" + writer + "\",,,,BN,,,,,,100,,,,yes,,\n"
				+ ",Bad " + suffix() + ",,,,,,BN,,,,,,abc,,,,no,,\n";

		JsonNode preview = preview(csv);
		assertThat(preview.get("rows").size()).isEqualTo(2);
		assertThat(preview.get("errors").asInt()).isEqualTo(1);

		asToken(post("/api/v1/staff/shop/books/import/" + preview.get("token").asText() + "/commit"), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.importHasErrors"));
	}

	@Test
	void aGoodFileCreatesDraftsAndTheWritersItNames() throws Exception {
		String writer = "Writer " + suffix();
		String title = "Good " + suffix();
		String csv = HEADER + ",\"" + title + "\",,\"" + writer + "\",,,,BN,,,,,,250,,,,yes,,\n";

		JsonNode preview = preview(csv);
		assertThat(preview.get("creates").asInt()).isEqualTo(1);
		assertThat(preview.get("errors").asInt()).isZero();

		asToken(post("/api/v1/staff/shop/books/import/" + preview.get("token").asText() + "/commit"), masterToken)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.created").value(1));

		String status = jdbc.queryForObject("select status from shop_books where title = ?", String.class, title);
		assertThat(status).isEqualTo("DRAFT");
		Integer writers = jdbc.queryForObject("select count(*) from shop_writers where name_en = ?", Integer.class, writer);
		assertThat(writers).isEqualTo(1);
	}

	@Test
	void aTokenCommitsOnce() throws Exception {
		String csv = HEADER + ",\"Once " + suffix() + "\",,,,,,BN,,,,,,80,,,,no,,\n";
		String token = preview(csv).get("token").asText();

		asToken(post("/api/v1/staff/shop/books/import/" + token + "/commit"), masterToken).andExpect(status().isOk());
		asToken(post("/api/v1/staff/shop/books/import/" + token + "/commit"), masterToken)
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.message").value("shopErrors.importExpired"));
	}

	private JsonNode preview(String csv) throws Exception {
		String response = mockMvc.perform(multipart("/api/v1/staff/shop/books/import/preview")
				.file(new MockMultipartFile("file", "books.csv", "text/csv", csv.getBytes(StandardCharsets.UTF_8)))
				.header("Authorization", "Bearer " + masterToken))
				.andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		return json.readTree(response);
	}

	private static String suffix() {
		return UUID.randomUUID().toString().substring(0, 8);
	}

}
