package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;

/**
 * With the courses switched on, a visitor with no account reads the public catalogue and course pages (contracts section 3), and the
 * payment provider reaches the course order callbacks; everything for students and staff still needs a sign-in.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsPublicAccessIT extends PostgresIntegrationTest {

	private static final String NO_COURSE = "00000000-0000-4000-8000-000000000000";

	@Autowired
	private MockMvc mockMvc;

	@Test
	void aVisitorReadsTheCatalogueAndCoursePages() throws Exception {
		mockMvc.perform(get("/api/v1/lms/categories")).andExpect(status().isOk());
		mockMvc.perform(get("/api/v1/lms/courses")).andExpect(status().isOk());
		// An unknown course is a 404 for a visitor, not a sign-in demand.
		mockMvc.perform(get("/api/v1/lms/courses/" + NO_COURSE)).andExpect(status().isNotFound());
		mockMvc.perform(get("/api/v1/lms/courses/" + NO_COURSE + "/reviews"))
			.andExpect(result -> assertThat(result.getResponse().getStatus()).isNotIn(401, 403));
	}

	@Test
	void thePaymentProviderReachesTheCourseOrderCallbacks() throws Exception {
		mockMvc.perform(post("/api/v1/course-orders/LMS-NO-SUCH/ipn"))
			.andExpect(result -> assertThat(result.getResponse().getStatus()).isNotIn(401, 403));
		mockMvc.perform(get("/api/v1/course-orders/LMS-NO-SUCH/return"))
			.andExpect(result -> assertThat(result.getResponse().getStatus()).isNotIn(401, 403));
	}

	@Test
	void studentAndStaffRoutesStillNeedASignIn() throws Exception {
		mockMvc.perform(get("/api/v1/me/lms/courses")).andExpect(status().isUnauthorized());
		mockMvc.perform(post("/api/v1/lms/orders")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/v1/staff/lms/courses")).andExpect(status().isUnauthorized());
		mockMvc.perform(post("/api/v1/lms/courses/" + NO_COURSE + "/enrol")).andExpect(status().isUnauthorized());
	}

}
