package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsSectionDraft;

import tools.jackson.databind.JsonNode;

/** A free course: the student enrols at once, once; a paid one refuses; favourites mark and unmark a published course. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsFreeEnrolIT extends LearnTestSupport {

	private UUID free;

	@BeforeEach
	void setUp() {
		setUpUsers();
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন",
				List.of(item(LmsItemKind.CLASS, true, null, "free-video", 15)));
		LmsCourseDraft draft = new LmsCourseDraft("Free course " + UUID.randomUUID(), "ফ্রি", "s", "s", "d", "d", null, null,
				BigDecimal.ZERO, null, null, false, 3, new LmsAccessRule(LmsAccessKind.DAYS, null, 30), null, List.of(), List.of(),
				null, List.of(section), null, null, null);
		free = publish(draft);
	}

	@Test
	void aFreeCourseEnrolsTheStudentOnceWithTheAccessEnd() throws Exception {
		asStudent(post("/api/v1/lms/courses/" + free + "/enrol")).andExpect(status().isNoContent());
		asStudent(post("/api/v1/lms/courses/" + free + "/enrol")).andExpect(status().isNoContent());
		Integer rows = jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ? and student_id = ?", Integer.class,
				free, student);
		assertThat(rows).isEqualTo(1);
		String plan = jdbc.queryForObject("select plan from lms_enrolments where course_id = ? and student_id = ?", String.class,
				free, student);
		assertThat(plan).isEqualTo("FREE");
		Integer daysLeft = jdbc.queryForObject("""
				select extract(day from access_ends_at - now())::int from lms_enrolments where course_id = ? and student_id = ?
				""", Integer.class, free, student);
		assertThat(daysLeft).isBetween(28, 31);
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + free)));
		assertThat(detail.get("enrolment").get("plan").asText()).isEqualTo("FREE");
		assertThat(detail.get("enrolment").get("status").asText()).isEqualTo("COMPLETED");
	}

	@Test
	void aFreeCourseCanBeTakenAgainAfterItsAccessEnded() throws Exception {
		asStudent(post("/api/v1/lms/courses/" + free + "/enrol")).andExpect(status().isNoContent());
		jdbc.update("update lms_enrolments set access_ends_at = now() - interval '1 day' where course_id = ? and student_id = ?", free,
				student);

		asStudent(post("/api/v1/lms/courses/" + free + "/enrol")).andExpect(status().isNoContent());

		assertThat(jdbc.queryForObject("select count(*) from lms_enrolments where course_id = ? and student_id = ?", Integer.class,
				free, student)).isEqualTo(2);
		assertThat(jdbc.queryForObject(
				"select count(*) from lms_enrolments where course_id = ? and student_id = ? and revoked_at is null and access_ends_at > now()",
				Integer.class, free, student)).isEqualTo(1);
	}

	@Test
	void aPaidCourseRefusesTheFreeEnrolment() throws Exception {
		UUID paid = publish(draft("Paid " + UUID.randomUUID(), BigDecimal.valueOf(500), List.of()));
		asStudent(post("/api/v1/lms/courses/" + paid + "/enrol"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LMS_REFUSED"))
			.andExpect(jsonPath("$.message").value("courses.errors.notFree"));
	}

	@Test
	void aDraftCannotBeEnrolledIn() throws Exception {
		UUID draftCourse = saved(draft("Draft " + UUID.randomUUID(), BigDecimal.ZERO, List.of()), "DRAFT");
		asStudent(post("/api/v1/lms/courses/" + draftCourse + "/enrol")).andExpect(status().isNotFound());
	}

	@Test
	void aStaffTokenCannotEnrol() throws Exception {
		String staff = tokenOf(admin, Role.MASTER_ADMIN);
		asToken(post("/api/v1/lms/courses/" + free + "/enrol"), staff).andExpect(status().isForbidden());
	}

	@Test
	void aFavouriteMarksAndUnmarksACourse() throws Exception {
		asStudent(put("/api/v1/me/favourites/courses/" + free)).andExpect(status().isNoContent());
		JsonNode marked = body(asStudent(get("/api/v1/lms/courses/" + free)));
		assertThat(marked.get("favourite").asBoolean()).isTrue();
		asStudent(delete("/api/v1/me/favourites/courses/" + free)).andExpect(status().isNoContent());
		JsonNode unmarked = body(asStudent(get("/api/v1/lms/courses/" + free)));
		assertThat(unmarked.get("favourite").asBoolean()).isFalse();
	}

	@Test
	void aFavouriteOfADraftIsNotFound() throws Exception {
		UUID draftCourse = saved(draft("Draft " + UUID.randomUUID(), BigDecimal.ZERO, List.of()), "DRAFT");
		asStudent(put("/api/v1/me/favourites/courses/" + draftCourse)).andExpect(status().isNotFound());
	}

}
