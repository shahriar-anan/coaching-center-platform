package com.coachingcenter.api.lms.community;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * Shared setup for the community tests: signed-in users (password {@code password1}), courses with their live drafts and item
 * index, enrolments, and the Instructor link. Every row gets a fresh id, so tests in one database do not see each other.
 */
final class CommunityTestSupport {

	static final String PASSWORD = "password1";

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private final JdbcTemplate jdbc;

	private final PasswordEncoder passwords;

	private final MockMvc mockMvc;

	private final ObjectMapper json;

	CommunityTestSupport(JdbcTemplate jdbc, PasswordEncoder passwords, MockMvc mockMvc, ObjectMapper json) {
		this.jdbc = jdbc;
		this.passwords = passwords;
		this.mockMvc = mockMvc;
		this.json = json;
	}

	/** An active user with a login. Students get a student profile (their name), others an admin profile. */
	UUID user(String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, 'ACTIVE', now(), now())
				""", id, "+88016" + digits, "community-" + id + "@example.com", passwords.encode(PASSWORD), role);
		if ("STUDENT".equals(role)) {
			jdbc.update("INSERT INTO student_profiles (user_id, full_name, student_code) VALUES (?, 'Rahim Test', ?)", id,
					"C" + id.toString().substring(0, 8));
		}
		else {
			jdbc.update("INSERT INTO admin_profiles (user_id, full_name) VALUES (?, 'Centre Staff')", id);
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

	/** A staff record for an Instructor user (the user is linked to it, so it can be put on a course). */
	UUID instructor(UUID userId) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into lms_instructors (id, name_en, name_bn, user_id) values (?, 'Teacher', 'শিক্ষক', ?)", id, userId);
		return id;
	}

	/** A live draft with the given instructors and items, in one section. */
	LmsCourseDraft draft(List<UUID> instructorIds, LmsItemDraft... items) {
		LmsCourseDraft base = LmsTestData.draft("Course", BigDecimal.valueOf(1000), 3, null, List.of(items));
		return new LmsCourseDraft(base.titleEn(), base.titleBn(), "", "", "", "", null, null, base.price(), null, null, false,
				base.graceDays(), new LmsAccessRule(LmsAccessKind.NONE, null, null), null, instructorIds, List.of(), null,
				base.sections(), base.plannedClasses(), base.plannedExams(), base.discountAmount());
	}

	/** A published course with its items indexed (as a publish does). */
	UUID course(UUID createdBy, LmsCourseDraft draft) {
		UUID id = LmsTestData.course(jdbc, createdBy, draft, "PUBLISHED");
		LmsTestData.indexItems(jdbc, id, draft);
		return id;
	}

	/** An enrolment whose first part is due {@code daysAgo} days before today, unpaid (locked, once past the grace days). */
	UUID enrolmentDueDaysAgo(UUID courseId, UUID studentId, UUID createdBy, int daysAgo) {
		LocalDate today = LocalDate.now(DHAKA);
		return LmsTestData.enrolment(jdbc, courseId, studentId, createdBy, BigDecimal.valueOf(1000),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(1000), today.minusDays(daysAgo))));
	}

	/** An enrolment whose only part is due in 60 days, unpaid: the class opens. */
	UUID enrolmentActive(UUID courseId, UUID studentId, UUID createdBy) {
		return LmsTestData.enrolment(jdbc, courseId, studentId, createdBy, BigDecimal.valueOf(1000),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(1000), LocalDate.now(DHAKA).plusDays(60))));
	}

	/** Puts an enrolment's parts so the student has paid in full. */
	void paid(UUID enrolmentId, UUID recordedBy) {
		LmsTestData.payment(jdbc, enrolmentId, BigDecimal.valueOf(1000), LocalDate.now(DHAKA), false, recordedBy);
	}

	int count(String sql, Object... args) {
		Integer value = jdbc.queryForObject(sql, Integer.class, args);
		return value == null ? 0 : value;
	}

	JdbcTemplate jdbc() {
		return jdbc;
	}

	MockMvc mockMvc() {
		return mockMvc;
	}

	ObjectMapper json() {
		return json;
	}

}
