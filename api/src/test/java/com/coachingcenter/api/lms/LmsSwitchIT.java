package com.coachingcenter.api.lms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;

/** With {@code app.courses.enabled} at its default (off), every course route answers 404 for everyone, and other routes are untouched. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsSwitchIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private LmsSwitch lmsSwitch;

	@Test
	void theSwitchIsOffByDefault() {
		assertThat(lmsSwitch.isEnabled()).isFalse();
	}

	@Test
	void everyCourseRouteAnswers404WhileTheSwitchIsOff() throws Exception {
		mockMvc.perform(get("/api/v1/lms/categories"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));
		mockMvc.perform(get("/api/v1/me/lms/courses"))
			.andExpect(status().isNotFound());
		mockMvc.perform(post("/api/v1/staff/lms/courses").contentType(MediaType.APPLICATION_JSON).content("{}"))
			.andExpect(status().isNotFound());
		mockMvc.perform(post("/api/v1/course-orders/TRAN-1/ipn"))
			.andExpect(status().isNotFound());
		mockMvc.perform(get("/api/v1/me/favourites/courses/00000000-0000-0000-0000-000000000000"))
			.andExpect(status().isNotFound());
	}

	@Test
	void otherRoutesAreNotAffected() throws Exception {
		mockMvc.perform(get("/api/v1/catalog/books")).andExpect(status().isUnauthorized());
	}

	@Test
	void theSwitchReadsItsFlag() {
		assertThat(new LmsSwitch(true).isEnabled()).isTrue();
		assertThat(new LmsSwitch(false).isEnabled()).isFalse();
	}

}
