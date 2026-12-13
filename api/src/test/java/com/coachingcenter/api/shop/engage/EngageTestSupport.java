package com.coachingcenter.api.shop.engage;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/**
 * Fixtures for the engagement ITs: accounts made with plain SQL, signed in through the login endpoint, and settings the tests change
 * and then put back. Ids and fake contact details only (example.com).
 */
final class EngageTestSupport {

	static final String PASSWORD = "password1";

	private static final Pattern TOKEN = Pattern.compile("\"accessToken\":\"([^\"]+)\"");

	private EngageTestSupport() {
	}

	/** An active account of the given role ({@code STUDENT}, {@code SYSTEM_ADMIN} or {@code MASTER_ADMIN}). */
	static UUID account(JdbcTemplate jdbc, PasswordEncoder passwords, String role) {
		UUID id = UUID.randomUUID();
		int digits = ThreadLocalRandom.current().nextInt(100_000_000, 999_999_999);
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, "+8801" + digits, "user-" + id + "@example.com", passwords.encode(PASSWORD), role);
		return id;
	}

	/** Signs the account in and returns its access token. */
	static String token(MockMvc mockMvc, JdbcTemplate jdbc, UUID userId) throws Exception {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, userId);
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"identifier\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andExpect(status().isOk())
			.andReturn();
		String body = result.getResponse().getContentAsString();
		Matcher token = TOKEN.matcher(body);
		if (!token.find()) {
			throw new IllegalStateException("No access token in the login answer.");
		}
		return token.group(1);
	}

	/** Sets one {@code shop.<field>} setting to a JSON value (for example {@code "\"SIGNED_IN\""} or {@code false}). */
	static void setting(JdbcTemplate jdbc, String field, String json) {
		jdbc.update("""
				INSERT INTO site_settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, NULL, now())
				ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at
				""", "shop." + field, json);
	}

	/** Takes a setting back to its default (the row is removed, so the code default applies). */
	static void resetSetting(JdbcTemplate jdbc, String field) {
		jdbc.update("DELETE FROM site_settings WHERE setting_key = ?", "shop." + field);
	}

	/** A published set of the given books (a set price of 100 per book, for the tests that only need membership). */
	static UUID set(JdbcTemplate jdbc, UUID... books) {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO shop_sets (id, title_en, title_bn, price, status) VALUES (?, ?, ?, 100, 'PUBLISHED')", id,
				"Set " + id.toString().substring(0, 8), "সেট");
		for (int i = 0; i < books.length; i++) {
			jdbc.update("INSERT INTO shop_set_books (set_id, book_id, position) VALUES (?, ?, ?)", id, books[i], i);
		}
		return id;
	}

}
