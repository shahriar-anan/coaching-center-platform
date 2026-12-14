package com.coachingcenter.api.shop.store;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import tools.jackson.databind.ObjectMapper;

/** Users, sign-in and unique names for the bookstore's integration tests. Each test uses its own tag, so the shared database never collides. */
final class StoreItSupport {

	static final String PASSWORD = "password1";

	private final JdbcTemplate jdbc;

	private final PasswordEncoder passwords;

	private final MockMvc mockMvc;

	private final ObjectMapper json;

	StoreItSupport(JdbcTemplate jdbc, PasswordEncoder passwords, MockMvc mockMvc, ObjectMapper json) {
		this.jdbc = jdbc;
		this.passwords = passwords;
		this.mockMvc = mockMvc;
		this.json = json;
	}

	/**
	 * A lower-case word that no other test uses, for titles and searches: 16 random letters and no common prefix. The search
	 * matches on word similarity above 0.3, so a short tag with a shared prefix matched other tests' books in a shared database.
	 */
	static String tag() {
		StringBuilder word = new StringBuilder(16);
		for (int i = 0; i < 16; i++) {
			word.append((char) ('a' + ThreadLocalRandom.current().nextInt(26)));
		}
		return word.toString();
	}

	/** An active user with a login. A student gets a student profile too. */
	UUID user(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, "+88018" + digits, "shop-" + id + "@example.com", passwords.encode(PASSWORD), role);
		if ("STUDENT".equals(role)) {
			jdbc.update("INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, 'Shop Test', ?)", id,
					"S" + id.toString().substring(0, 8));
		}
		return id;
	}

	/** The access token of a user, from the login route. */
	String token(UUID userId) throws Exception {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, userId);
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("identifier", phone, "password", PASSWORD))))
			.andExpect(status().isOk())
			.andReturn();
		return json.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
	}

}
