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
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * Course reviews (plan D18): enrolled students only, once, 1 to 5 stars; staff moderation (approve, hide, feature only an approved
 * review with a comment) for admins, refused to an Instructor; each moderation audited.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsReviewIT extends PostgresIntegrationTest {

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
	void anEnrolledStudentReviewsOnceAndTheReviewWaitsAsPending() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentActive(course, student, master);
		String token = support.token(student);

		send("/api/v1/me/lms/courses/" + course + "/review", token, Map.of("rating", 5, "comment", "  Clear teaching.  "))
			.andExpect(status().isNoContent());

		assertThat(support.count("select count(*) from lms_reviews where course_id = ? and status = 'PENDING' and rating = 5", course))
			.isEqualTo(1);
		assertThat(jdbc.queryForObject("select comment from lms_reviews where course_id = ?", String.class, course))
			.isEqualTo("Clear teaching.");
		send("/api/v1/me/lms/courses/" + course + "/review", token, Map.of("rating", 3, "comment", "Again"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.reviewTwice"));
	}

	@Test
	void aStudentWhoIsNotEnrolledCannotReview() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));

		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 4, "comment", "Nice"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LMS_REFUSED"))
			.andExpect(jsonPath("$.message").value("courses.errors.reviewEnrolled"));
	}

	@Test
	void aLockedButEnrolledStudentCanStillReview() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		support.enrolmentDueDaysAgo(course, student, master, 30);

		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 2))
			.andExpect(status().isNoContent());
	}

	@Test
	void ratingsOutsideOneToFiveAreAValidationError() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(true)));
		support.enrolmentActive(course, student, master);
		String token = support.token(student);

		send("/api/v1/me/lms/courses/" + course + "/review", token, Map.of("rating", 0)).andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		send("/api/v1/me/lms/courses/" + course + "/review", token, Map.of("rating", 6)).andExpect(status().isBadRequest());
		assertThat(support.count("select count(*) from lms_reviews where course_id = ?", course)).isZero();
	}

	@Test
	void theMasterAdminModeratesAndOnlyAnApprovedReviewWithACommentIsFeatured() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		support.enrolmentActive(course, student, master);
		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 5, "comment", "Great"))
			.andExpect(status().isNoContent());
		UUID review = jdbc.queryForObject("select id from lms_reviews where course_id = ?", UUID.class, course);
		String masterToken = support.token(master);

		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/reviews").header("Authorization", "Bearer " + masterToken))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].status").value("PENDING"))
			.andExpect(jsonPath("$[0].authorName").value("Rahim Test"));

		send("/api/v1/staff/lms/reviews/" + review + "/moderate", masterToken, Map.of("status", "APPROVED", "featured", true))
			.andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select featured from lms_reviews where id = ?", Boolean.class, review)).isTrue();
		assertThat(support.count("select count(*) from audit_log where action = 'LMS_REVIEW_MODERATED' and entity_id = ?", review))
			.isEqualTo(1);

		send("/api/v1/staff/lms/reviews/" + review + "/moderate", masterToken, Map.of("status", "HIDDEN", "featured", true))
			.andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select status || ':' || featured from lms_reviews where id = ?", String.class, review))
			.isEqualTo("HIDDEN:false");
		send("/api/v1/staff/lms/reviews/" + review + "/moderate", masterToken, Map.of("status", "PENDING", "featured", false))
			.andExpect(status().isBadRequest());
	}

	@Test
	void anApprovedReviewWithoutACommentIsNotFeatured() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		support.enrolmentActive(course, student, master);
		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 4))
			.andExpect(status().isNoContent());
		UUID review = jdbc.queryForObject("select id from lms_reviews where course_id = ?", UUID.class, course);

		send("/api/v1/staff/lms/reviews/" + review + "/moderate", support.token(master), Map.of("status", "APPROVED", "featured", true))
			.andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select status || ':' || featured from lms_reviews where id = ?", String.class, review))
			.isEqualTo("APPROVED:false");
	}

	@Test
	void aSystemAdminModeratesAndAnInstructorDoesNot() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID system = support.user("SYSTEM_ADMIN");
		UUID teacher = support.user("INSTRUCTOR");
		UUID student = support.user("STUDENT");
		support.instructor(teacher);
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		support.enrolmentActive(course, student, master);
		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 1))
			.andExpect(status().isNoContent());
		UUID review = jdbc.queryForObject("select id from lms_reviews where course_id = ?", UUID.class, course);

		send("/api/v1/staff/lms/reviews/" + review + "/moderate", support.token(teacher), Map.of("status", "APPROVED", "featured", false))
			.andExpect(status().isForbidden());
		send("/api/v1/staff/lms/reviews/" + review + "/moderate", support.token(system), Map.of("status", "APPROVED", "featured", false))
			.andExpect(status().isNoContent());
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/reviews").header("Authorization", "Bearer " + support.token(teacher)))
			.andExpect(status().isForbidden());
	}

	@Test
	void approveAndHideNeedNoFeaturedField() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		support.enrolmentActive(course, student, master);
		send("/api/v1/me/lms/courses/" + course + "/review", support.token(student), Map.of("rating", 4))
			.andExpect(status().isNoContent());
		UUID review = jdbc.queryForObject("select id from lms_reviews where course_id = ?", UUID.class, course);

		send("/api/v1/staff/lms/reviews/" + review + "/moderate", support.token(master), Map.of("status", "APPROVED"))
			.andExpect(status().isNoContent());
		send("/api/v1/staff/lms/reviews/" + review + "/moderate", support.token(master), Map.of("status", "HIDDEN"))
			.andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("select status from lms_reviews where id = ?", String.class, review)).isEqualTo("HIDDEN");
	}

	private ResultActions send(String path, String token, Object body) throws Exception {
		return mockMvc.perform(post(path).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

}
