package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.JsonNode;

/** The staff watch report: opened and finished counts over the live enrolments; an Instructor only for a course they teach. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsWatchReportIT extends LearnTestSupport {


	private LmsItemDraft classA;

	private LmsItemDraft classB;

	private LmsItemDraft exam;

	private UUID instructorUser;

	private UUID otherInstructorUser;

	private UUID course;

	@BeforeEach
	void setUp() {
		setUpUsers();
		classA = item(LmsItemKind.CLASS, true, null, "a-video", 10);
		classB = item(LmsItemKind.CLASS, true, null, "b-video", 10);
		exam = item(LmsItemKind.EXAM, true, null, null, null);
		instructorUser = LmsTestData.user(jdbc, "INSTRUCTOR");
		otherInstructorUser = LmsTestData.user(jdbc, "INSTRUCTOR");
		UUID instructor = UUID.randomUUID();
		jdbc.update("insert into lms_instructors (id, name_en, name_bn, user_id) values (?, 'Teacher', 'শিক্ষক', ?)", instructor,
				instructorUser);
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", List.of(classA, classB, exam));
		LmsCourseDraft taught = new LmsCourseDraft("Watch " + UUID.randomUUID(), "ওয়াচ", "s", "s", "d", "d", null, null,
				BigDecimal.ZERO, null, null, false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(instructor),
				List.of(), null, List.of(section), null, null, null);
		course = publish(taught);
	}

	@Test
	void theCountsAreTheLiveEnrolmentsOpenedAndFinished() throws Exception {
		UUID second = LmsTestData.user(jdbc, "STUDENT");
		LmsTestData.enrolment(jdbc, course, student, admin, BigDecimal.ZERO,
				List.of());
		LmsTestData.enrolment(jdbc, course, second, admin, BigDecimal.ZERO,
				List.of());
		asStudent(get("/api/v1/me/lms/items/" + classA.id())).andExpect(status().isOk());
		asStudent(post("/api/v1/me/lms/items/" + classA.id() + "/progress")
			.contentType(MediaType.APPLICATION_JSON).content("{\"done\":true}")).andExpect(status().isOk());
		asToken(get("/api/v1/me/lms/items/" + classA.id()), tokenOf(second, Role.STUDENT)).andExpect(status().isOk());

		JsonNode report = body(asToken(get("/api/v1/staff/lms/courses/" + course + "/watch"), tokenOf(admin, Role.MASTER_ADMIN)));
		assertThat(report).hasSize(2);
		JsonNode a = report.get(0);
		assertThat(a.get("itemId").asText()).isEqualTo(classA.id().toString());
		assertThat(a.get("opened").asLong()).isEqualTo(2);
		assertThat(a.get("finished").asLong()).isEqualTo(1);
		JsonNode b = report.get(1);
		assertThat(b.get("opened").asLong()).isZero();
		assertThat(b.get("finished").asLong()).isZero();
	}

	@Test
	void aRevokedEnrolmentIsLeftOut() throws Exception {
		UUID revoked = LmsTestData.user(jdbc, "STUDENT");
		UUID enrolment = LmsTestData.enrolment(jdbc, course, revoked, admin, BigDecimal.ZERO,
				List.of());
		asToken(get("/api/v1/me/lms/items/" + classB.id()), tokenOf(revoked, Role.STUDENT)).andExpect(status().isOk());
		jdbc.update("update lms_enrolments set revoked_at = now() where id = ?", enrolment);
		JsonNode report = body(asToken(get("/api/v1/staff/lms/courses/" + course + "/watch"), tokenOf(admin, Role.MASTER_ADMIN)));
		assertThat(report.get(1).get("opened").asLong()).isZero();
	}

	@Test
	void theInstructorOfTheCourseMayRead() throws Exception {
		asToken(get("/api/v1/staff/lms/courses/" + course + "/watch"), tokenOf(instructorUser, Role.INSTRUCTOR))
			.andExpect(status().isOk());
	}

	@Test
	void anotherInstructorIsRefused() throws Exception {
		asToken(get("/api/v1/staff/lms/courses/" + course + "/watch"), tokenOf(otherInstructorUser, Role.INSTRUCTOR))
			.andExpect(status().isForbidden());
	}

	@Test
	void aStudentIsRefused() throws Exception {
		asStudent(get("/api/v1/staff/lms/courses/" + course + "/watch")).andExpect(status().isForbidden());
	}

}
