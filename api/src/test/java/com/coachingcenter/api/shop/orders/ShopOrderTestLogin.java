package com.coachingcenter.api.shop.orders;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

/** Staff accounts for the bookstore's MockMvc tests: a user with a known password, logged in through the API for a bearer token. */
final class ShopOrderTestLogin {

	private static final String PASSWORD = "password1";

	private ShopOrderTestLogin() {
	}

	/** A new active account with the role and an admin profile, so it has a name on the staff pages. */
	static UUID staff(JdbcTemplate jdbc, PasswordEncoder passwords, String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, "+88016" + digits, id + "@shop-test.example.com", passwords.encode(PASSWORD), role);
		jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Shop Test Staff')", id);
		return id;
	}

	/** The bearer token of the account, from the login route. */
	static String token(MockMvc mockMvc, JdbcTemplate jdbc, UUID userId) throws Exception {
		String phone = jdbc.queryForObject("select phone from users where id = ?", String.class, userId);
		MvcResult result = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"identifier\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andExpect(status().isOk())
			.andReturn();
		String body = result.getResponse().getContentAsString();
		String marker = "\"accessToken\":\"";
		int start = body.indexOf(marker) + marker.length();
		return body.substring(start, body.indexOf('"', start));
	}

}
