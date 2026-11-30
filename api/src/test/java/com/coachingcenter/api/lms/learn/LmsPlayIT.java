package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;

import tools.jackson.databind.JsonNode;

/** The play endpoint: the scrambled id decodes to the video, the resume point comes from the stored ranges, and locked items give nothing. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsPlayIT extends LearnTestSupport {

	private LmsItemDraft classItem;

	private LmsItemDraft examItem;

	private UUID course;

	@BeforeEach
	void setUp() {
		setUpUsers();
		classItem = item(LmsItemKind.CLASS, false, null, "dQw4w9WgXcQ", 10);
		examItem = item(LmsItemKind.EXAM, false, null, null, null);
		course = publish(draft("Play " + UUID.randomUUID(), BigDecimal.valueOf(500), List.of(classItem, examItem)));
	}

	@Test
	void theTokenDecodesToTheVideoAndTheWatermarkIsTheStudents() throws Exception {
		LearnTestData.paidInFull(jdbc, course, student, admin, 500);
		JsonNode play = body(asStudent(get("/api/v1/me/lms/items/" + classItem.id() + "/play")));
		assertThat(LearnPlayToken.decode(play.get("token").asText())).isEqualTo("dQw4w9WgXcQ");
		assertThat(play.get("source").asText()).isEqualTo("YOUTUBE");
		assertThat(play.get("resumeAt").asInt()).isZero();
		assertThat(play.get("durationSeconds").asInt()).isEqualTo(600);
		assertThat(play.get("watermark").get("phone").asText()).startsWith("+8801");
	}

	@Test
	void theResumePointIsTheFurthestWatchedSecondUntilDone() throws Exception {
		LearnTestData.paidInFull(jdbc, course, student, admin, 500);
		asStudent(post("/api/v1/me/lms/items/" + classItem.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content("{\"ranges\":[[0,120],[100,200]]}")).andExpect(status().isOk());
		JsonNode play = body(asStudent(get("/api/v1/me/lms/items/" + classItem.id() + "/play")));
		assertThat(play.get("resumeAt").asInt()).isEqualTo(200);
	}

	@Test
	void aLockedClassGivesNoTokenAndAnswers403() throws Exception {
		LearnTestData.locked(jdbc, course, student, admin, 500);
		asStudent(get("/api/v1/me/lms/items/" + classItem.id() + "/play"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.message").value("courses.errors.locked"));
	}

	@Test
	void anExamItemHasNoVideo() throws Exception {
		LearnTestData.paidInFull(jdbc, course, student, admin, 500);
		asStudent(get("/api/v1/me/lms/items/" + examItem.id() + "/play")).andExpect(status().isForbidden());
	}

}
