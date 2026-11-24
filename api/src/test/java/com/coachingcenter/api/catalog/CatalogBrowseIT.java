package com.coachingcenter.api.catalog;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class CatalogBrowseIT extends PostgresIntegrationTest {

	private static final String BOOK_EN = "AvailableBookEnglish";
	private static final String BOOK_BN = "উপলব্ধ বই";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private String master;

	private UUID availableBookId;

	private UUID unavailableBookId;

	private UUID bookCoverId;

	private String student;

	@BeforeEach
	void seedCatalog() throws Exception {
		master = token(seed("MASTER_ADMIN"));
		availableBookId = createBook(BOOK_EN, BOOK_BN, true);
		bookCoverId = uploadBookCover(availableBookId);
		unavailableBookId = createBook("HiddenBookEnglish", "লুকানো বই", false);

		String phone = uniquePhone();
		mockMvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"fullName":"Student","phone":"%s","email":"%s","password":"password1"}
					""".formatted(phone, uniqueEmail())))
			.andExpect(status().isCreated());
		student = tokenFromPhone(phone);
	}

	@Test
	void studentCatalogBrowse() throws Exception {
		mockMvc.perform(get("/api/v1/catalog/books")).andExpect(status().isUnauthorized());

		mockMvc.perform(get("/api/v1/catalog/books").header("Authorization", "Bearer " + student).param("q", BOOK_EN))
			.andExpect(jsonPath("$.content[?(@.titleEn=='" + BOOK_EN + "')]").exists());
		mockMvc.perform(get("/api/v1/catalog/books").header("Authorization", "Bearer " + student).param("q", "HiddenBookEnglish"))
			.andExpect(jsonPath("$.content.length()").value(0));
		mockMvc.perform(get("/api/v1/catalog/books").header("Authorization", "Bearer " + student).param("q", BOOK_EN))
			.andExpect(jsonPath("$.content[0].titleEn").value(BOOK_EN));
		mockMvc.perform(get("/api/v1/catalog/books").header("Authorization", "Bearer " + student).param("q", BOOK_BN))
			.andExpect(jsonPath("$.content[0].titleBn").value(BOOK_BN));
		mockMvc.perform(get("/api/v1/catalog/books/" + availableBookId).header("Authorization", "Bearer " + student))
			.andExpect(status().isOk());
		mockMvc.perform(get("/api/v1/catalog/books/" + unavailableBookId).header("Authorization", "Bearer " + student))
			.andExpect(status().isNotFound());

		mockMvc.perform(get("/api/v1/files/" + bookCoverId).header("Authorization", "Bearer " + student))
			.andExpect(status().isOk());

		mockMvc.perform(get("/api/v1/catalog/books").header("Authorization", "Bearer " + master))
			.andExpect(status().isForbidden());
	}

	private UUID createBook(String titleEn, String titleBn, boolean available) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/v1/books").header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{
					  "titleEn":"%s",
					  "titleBn":"%s",
					  "author":"Author",
					  "description":"Book description"
					}
					""".formatted(titleEn, titleBn)))
			.andExpect(status().isCreated())
			.andReturn();
		UUID bookId = id(result);
		mockMvc.perform(patch("/api/v1/books/" + bookId).header("Authorization", "Bearer " + master)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"price\":50}"))
			.andExpect(status().isOk());
		if (available) {
			mockMvc.perform(patch("/api/v1/books/" + bookId).header("Authorization", "Bearer " + master)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"available\":true}"))
				.andExpect(status().isOk());
		}
		return bookId;
	}

	private UUID uploadBookCover(UUID bookId) throws Exception {
		MvcResult result = mockMvc
			.perform(multipart("/api/v1/books/" + bookId + "/cover")
				.file(new MockMultipartFile("file", "cover.png", "image/png", "png".getBytes()))
				.header("Authorization", "Bearer " + master))
			.andExpect(status().isOk())
			.andReturn();
		return UUID.fromString(json.readTree(result.getResponse().getContentAsString()).get("coverFileId").asText());
	}

	private UUID id(MvcResult result) throws Exception {
		JsonNode node = json.readTree(result.getResponse().getContentAsString());
		return UUID.fromString(node.get("id").asText());
	}

	private UUID seed(String role) {
		UUID id = UUID.randomUUID();
		String phone = uniquePhone();
		new JdbcTemplate(dataSource).update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, phone, uniqueEmail(), passwords.encode("password1"), role);
		if ("STUDENT".equals(role)) {
			new JdbcTemplate(dataSource).update(
					"INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, 'Seed', ?)", id,
					"S" + id.toString().substring(0, 8));
		}
		else {
			new JdbcTemplate(dataSource).update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Admin')", id);
		}
		return id;
	}

	private String token(UUID userId) throws Exception {
		String phone = new JdbcTemplate(dataSource).queryForObject("select phone from users where id = ?", String.class,
				userId);
		return tokenFromPhone(phone);
	}

	private String tokenFromPhone(String phone) throws Exception {
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"identifier":"%s","password":"password1"}
					""".formatted(phone)))
			.andExpect(status().isOk())
			.andReturn();
		String body = result.getResponse().getContentAsString();
		String marker = "\"accessToken\":\"";
		int start = body.indexOf(marker) + marker.length();
		return body.substring(start, body.indexOf('"', start));
	}

	private static String uniquePhone() {
		int suffix = java.util.concurrent.ThreadLocalRandom.current().nextInt(100000000, 999999999);
		return "+8801" + suffix;
	}

	private static String uniqueEmail() {
		return "catalog-" + UUID.randomUUID() + "@example.com";
	}

}
