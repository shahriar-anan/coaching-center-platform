package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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

/** My courses: the item to continue with, the next dated item, and the progress of each live enrolment. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsMyCoursesIT extends LearnTestSupport {

	private LmsItemDraft first;

	private LmsItemDraft second;

	private LmsItemDraft exam;

	private LmsItemDraft soon;

	private UUID course;

	@BeforeEach
	void setUp() {
		setUpUsers();
		first = item(LmsItemKind.CLASS, true, null, "first-video", 10);
		second = item(LmsItemKind.CLASS, false, null, "second-video", 10);
		exam = item(LmsItemKind.EXAM, false, null, null, null);
		soon = item(LmsItemKind.CLASS, false, Instant.now().plus(4, ChronoUnit.DAYS), "soon-video", 10);
		course = publish(draft("Mine " + UUID.randomUUID(), BigDecimal.valueOf(900), List.of(first, second, exam, soon)));
		LearnTestData.paidInFull(jdbc, course, student, admin, 900);
	}

	@Test
	void aNewStudentContinuesWithTheFirstOpenClassAndSeesTheNextDatedItem() throws Exception {
		JsonNode mine = body(asStudent(get("/api/v1/me/lms/courses"))).get(0);
		assertThat(mine.get("continueItem").get("id").asText()).isEqualTo(first.id().toString());
		assertThat(mine.get("nextItem").get("id").asText()).isEqualTo(soon.id().toString());
		assertThat(mine.get("nextItem").get("live").asBoolean()).isTrue();
		assertThat(mine.get("enrolment").get("status").asText()).isEqualTo("COMPLETED");
		assertThat(mine.get("enrolment").get("progress").get("total").asInt()).isEqualTo(3);
		assertThat(mine.get("enrolment").get("progress").get("done").asInt()).isZero();
		assertThat(mine.get("course").get("enrolled").asBoolean()).isTrue();
	}

	@Test
	void theItemBeingWatchedIsTheOneToContinue() throws Exception {
		asStudent(post("/api/v1/me/lms/items/" + second.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content("{\"ranges\":[[0,60]]}")).andExpect(status().isOk());
		JsonNode mine = body(asStudent(get("/api/v1/me/lms/courses"))).get(0);
		assertThat(mine.get("continueItem").get("id").asText()).isEqualTo(second.id().toString());
		assertThat(mine.get("enrolment").get("progress").get("done").asInt()).isZero();
	}

	@Test
	void aFinishedClassDropsOutOfContinue() throws Exception {
		asStudent(post("/api/v1/me/lms/items/" + second.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}")).andExpect(status().isOk());
		JsonNode mine = body(asStudent(get("/api/v1/me/lms/courses"))).get(0);
		assertThat(mine.get("continueItem").get("id").asText()).isEqualTo(first.id().toString());
		assertThat(mine.get("enrolment").get("progress").get("done").asInt()).isEqualTo(1);
	}

	@Test
	void aRevokedEnrolmentIsNotListed() throws Exception {
		jdbc.update("update lms_enrolments set revoked_at = now() where student_id = ? and course_id = ?", student, course);
		assertThat(body(asStudent(get("/api/v1/me/lms/courses")))).isEmpty();
	}

	@Test
	void aStaffTokenIsRefused() throws Exception {
		asToken(get("/api/v1/me/lms/courses"), tokenOf(admin, com.coachingcenter.api.auth.Role.MASTER_ADMIN))
			.andExpect(status().isForbidden());
	}

}
