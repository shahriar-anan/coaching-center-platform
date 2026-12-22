package com.coachingcenter.api.lms.staff;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

/** Staff accounts for the course tests of this package: a user of a role who can sign in with the test password. */
final class LmsStaffTestSupport {

	static final String PASSWORD = "password1";

	private LmsStaffTestSupport() {
	}

	/** An active user with the role (STUDENT, SYSTEM_ADMIN, INSTRUCTOR), signed in. */
	static Staff staff(JdbcTemplate jdbc, PasswordEncoder passwords, MockMvc mockMvc, String role) throws Exception {
		UUID id = UUID.randomUUID();
		String phone = phone(id);
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, phone, id + "@lms-test.example.com", passwords.encode(PASSWORD), role);
		return new Staff(id, signIn(mockMvc, phone));
	}

	static String signIn(MockMvc mockMvc, String identifier) throws Exception {
		String body = mockMvc.perform(post("/api/v1/auth/login").header("X-Client-Type", "mobile")
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"identifier\":\"" + identifier + "\",\"password\":\"" + PASSWORD + "\"}"))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
		Matcher token = Pattern.compile("\"accessToken\":\"([^\"]+)\"").matcher(body);
		if (!token.find()) {
			throw new IllegalStateException("Sign-in gave no token: " + body);
		}
		return token.group(1);
	}

	/** A Bangladeshi mobile number of the form the users table requires, from the user id. */
	static String phone(UUID id) {
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		return "+88017" + digits;
	}

	/** A whole course draft with no access end, no options, no instructors and no PDFs. */
	static com.coachingcenter.api.lms.LmsCourseDraft draft(String titleEn, java.math.BigDecimal price,
			java.util.List<com.coachingcenter.api.lms.LmsSectionDraft> sections) {
		return new com.coachingcenter.api.lms.LmsCourseDraft(titleEn, "কোর্স", "", "", "", "", null, null, price, null, null, false, 3,
				new com.coachingcenter.api.lms.LmsAccessRule(com.coachingcenter.api.lms.LmsAccessKind.NONE, null, null), null,
				java.util.List.of(), java.util.List.of(), null, sections, null, null, null);
	}

	/** A section with the given items, in order. */
	static com.coachingcenter.api.lms.LmsSectionDraft section(com.coachingcenter.api.lms.LmsItemDraft... items) {
		return new com.coachingcenter.api.lms.LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", java.util.List.of(items));
	}

	/** A free class with a YouTube id (null for a class with no video yet). */
	static com.coachingcenter.api.lms.LmsItemDraft classItem(String videoId) {
		return new com.coachingcenter.api.lms.LmsItemDraft(UUID.randomUUID(), com.coachingcenter.api.lms.LmsItemKind.CLASS, "Class",
				"ক্লাস", true, null, videoId == null ? null : "YOUTUBE", videoId, null, 30, true, "", "", null, null, java.util.List.of());
	}

	/** A small real PNG (the image pipeline decodes it, so it must be a valid picture). */
	static byte[] png(int width, int height) throws java.io.IOException {
		java.awt.image.BufferedImage image = new java.awt.image.BufferedImage(width, height, java.awt.image.BufferedImage.TYPE_INT_RGB);
		java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
		javax.imageio.ImageIO.write(image, "png", out);
		return out.toByteArray();
	}

	/** A signed-in account: its user id and its bearer header value. */
	record Staff(UUID id, String token) {

		String bearer() {
			return "Bearer " + token;
		}

	}

}
