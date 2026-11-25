package com.coachingcenter.api.lms.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * Course announcements (plan D17): both languages required, posted by admins only, an Instructor sees the list of their own courses
 * only, and the posting is audited.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsAnnouncementIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private JdbcTemplate jdbc;

	private CommunityTestSupport support;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		support = new CommunityTestSupport(jdbc, passwords, mockMvc, json);
	}

	@Test
	void theMasterAdminPostsInBothLanguagesAndTheListShowsIt() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		String token = support.token(master);

		send("/api/v1/staff/lms/courses/" + course + "/announcements", token, fields("Class moved", "ক্লাস সরানো হয়েছে", "Room 2 on Friday.",
				"শুক্রবার ২ নম্বর কক্ষে।"))
			.andExpect(status().isNoContent());

		assertThat(support.count("select count(*) from lms_announcements where course_id = ? and title_bn = 'ক্লাস সরানো হয়েছে'", course))
			.isEqualTo(1);
		assertThat(support.count("select count(*) from audit_log where action = 'LMS_ANNOUNCEMENT_POSTED'")).isPositive();
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/announcements").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].titleEn").value("Class moved"))
			.andExpect(jsonPath("$[0].bodyBn").value("শুক্রবার ২ নম্বর কক্ষে।"));
	}

	@Test
	void bothLanguagesAreRequired() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		String token = support.token(master);

		send("/api/v1/staff/lms/courses/" + course + "/announcements", token, fields("Only English", "", "Body", "শরীর"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.announcementFields"));
		send("/api/v1/staff/lms/courses/" + course + "/announcements", token, fields("T", "ট", "B", "   "))
			.andExpect(status().isConflict());
		assertThat(support.count("select count(*) from lms_announcements where course_id = ?", course)).isZero();
	}

	@Test
	void aTitleOverThreeHundredCharactersIsAValidationError() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));

		send("/api/v1/staff/lms/courses/" + course + "/announcements", support.token(master),
				fields("x".repeat(301), "ট", "Body", "শরীর"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void aSystemAdminPostsAndAnInstructorReadsOnlyTheirOwnCourses() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID system = support.user("SYSTEM_ADMIN");
		UUID teacher = support.user("INSTRUCTOR");
		UUID outsider = support.user("INSTRUCTOR");
		UUID linked = support.instructor(teacher);
		support.instructor(outsider);
		UUID course = support.course(master, support.draft(List.of(linked), LmsTestData.classItem(false)));

		send("/api/v1/staff/lms/courses/" + course + "/announcements", support.token(system), fields("Hello", "হ্যালো", "Body", "শরীর"))
			.andExpect(status().isNoContent());
		send("/api/v1/staff/lms/courses/" + course + "/announcements", support.token(teacher), fields("Mine", "আমার", "Body", "শরীর"))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/announcements").header("Authorization", "Bearer " + support.token(teacher)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].titleEn").value("Hello"));
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/announcements").header("Authorization", "Bearer " + support.token(outsider)))
			.andExpect(status().isForbidden());
	}

	private static Map<String, String> fields(String titleEn, String titleBn, String bodyEn, String bodyBn) {
		return Map.of("titleEn", titleEn, "titleBn", titleBn, "bodyEn", bodyEn, "bodyBn", bodyBn);
	}

	private ResultActions send(String path, String token, Object body) throws Exception {
		return mockMvc.perform(post(path).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

}
