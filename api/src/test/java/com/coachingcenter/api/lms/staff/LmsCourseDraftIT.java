package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.classItem;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.draft;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.section;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Staff course create, the draft, staged edits against the live version, and who may read or save (contracts sections 3 and 4). */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsCourseDraftIT extends PostgresIntegrationTest {

	private static final String BASE = "/api/v1/staff/lms/courses";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private JdbcTemplate jdbc() {
		return new JdbcTemplate(dataSource);
	}

	@Test
	void createThenSaveTheDraftAndSeeItInTheList() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String titleEn = "Course " + UUID.randomUUID();
		MvcResult created = mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"" + titleEn + "\",\"titleBn\":\"কোর্স\",\"categoryId\":null}"))
			.andExpect(status().isCreated())
			.andReturn();
		String id = json.readTree(created.getResponse().getContentAsString()).get("id").asText();

		mockMvc.perform(get(BASE + "/" + id).header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("DRAFT"))
			.andExpect(jsonPath("$.live.titleEn").value(titleEn))
			.andExpect(jsonPath("$.live.access.kind").value("FIXED_DATE"))
			.andExpect(jsonPath("$.deletable").value(true));

		LmsCourseDraft changed = draft("Renamed " + titleEn, BigDecimal.valueOf(500), List.of(section(classItem(null))));
		mockMvc.perform(put(BASE + "/" + id + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(changed)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.live.titleEn").value("Renamed " + titleEn))
			.andExpect(jsonPath("$.staged").doesNotExist());

		JsonNode rows = json.readTree(mockMvc.perform(get(BASE).header("Authorization", system.bearer()))
			.andReturn().getResponse().getContentAsString());
		boolean listed = false;
		for (JsonNode row : rows) {
			if (row.get("id").asText().equals(id)) {
				listed = true;
				assertThat(row.get("titleEn").asText()).isEqualTo("Renamed " + titleEn);
				assertThat(row.get("changesWaiting").asBoolean()).isFalse();
			}
		}
		assertThat(listed).isTrue();
		assertThat(audit("LMS_COURSE_CREATED", id)).isEqualTo(1);
	}

	@Test
	void anInstructorCannotSaveADraft() throws Exception {
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		UUID course = LmsTestData.course(jdbc(), instructor.id(), draft("Locked", BigDecimal.ZERO, List.of()), "DRAFT");

		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", instructor.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(draft("Changed", BigDecimal.ZERO, List.of()))))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
	}

	@Test
	void aSaveOnAPublishedCourseWaitsAsAStagedRevisionUntilItEqualsTheLiveOne() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		LmsCourseDraft live = draft("Live title", BigDecimal.valueOf(1000), List.of(section(classItem("dQw4w9WgXcQ"))));
		UUID course = LmsTestData.course(jdbc(), system.id(), live, "PUBLISHED");

		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(draft("Staged title", BigDecimal.valueOf(1000), live.sections()))))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.live.titleEn").value("Live title"))
			.andExpect(jsonPath("$.staged.titleEn").value("Staged title"))
			.andExpect(jsonPath("$.stagedBy").isNotEmpty())
			.andExpect(jsonPath("$.changes[0].key").value("fields.titleEn"));
		assertThat(audit("LMS_COURSE_STAGED", course.toString())).isEqualTo(1);

		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(live)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.staged").doesNotExist())
			.andExpect(jsonPath("$.changes").isEmpty());
	}

	@Test
	void discardDropsTheStagedRevision() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		LmsCourseDraft live = draft("Discard me", BigDecimal.valueOf(100), List.of(section(classItem("dQw4w9WgXcQ"))));
		UUID course = LmsTestData.course(jdbc(), system.id(), live, "PUBLISHED");
		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(draft("Other", BigDecimal.valueOf(100), live.sections()))))
			.andExpect(status().isOk());

		mockMvc.perform(post(BASE + "/" + course + "/discard").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.staged").doesNotExist())
			.andExpect(jsonPath("$.live.titleEn").value("Discard me"));
	}

	@Test
	void anInstructorReadsOnlyTheirOwnCourses() throws Exception {
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		UUID profile = UUID.randomUUID();
		jdbc().update("insert into lms_instructors (id, name_en, name_bn, user_id) values (?, 'Teacher', 'শিক্ষক', ?)", profile,
				instructor.id());
		UUID mine = LmsTestData.course(jdbc(), instructor.id(), withInstructors(draft("Mine", BigDecimal.ZERO, List.of()), profile),
				"PUBLISHED");
		UUID theirs = LmsTestData.course(jdbc(), instructor.id(), draft("Not mine", BigDecimal.ZERO, List.of()), "PUBLISHED");

		mockMvc.perform(get(BASE + "/" + mine).header("Authorization", instructor.bearer())).andExpect(status().isOk());
		mockMvc.perform(get(BASE + "/" + theirs).header("Authorization", instructor.bearer())).andExpect(status().isForbidden());

		JsonNode rows = json.readTree(mockMvc.perform(get(BASE).header("Authorization", instructor.bearer()))
			.andReturn().getResponse().getContentAsString());
		List<String> ids = new java.util.ArrayList<>();
		for (JsonNode row : rows) {
			ids.add(row.get("id").asText());
		}
		assertThat(ids).contains(mine.toString()).doesNotContain(theirs.toString());
	}

	@Test
	void aStudentCannotReadCourses() throws Exception {
		Staff student = staff(jdbc(), passwords, mockMvc, "STUDENT");
		mockMvc.perform(get(BASE).header("Authorization", student.bearer())).andExpect(status().isForbidden());
	}

	private static LmsCourseDraft withInstructors(LmsCourseDraft base, UUID instructor) {
		return new LmsCourseDraft(base.titleEn(), base.titleBn(), base.summaryEn(), base.summaryBn(), base.descriptionEn(),
				base.descriptionBn(), base.categoryId(), base.coverUrl(), base.price(), base.discountPercent(), base.discountEndsAt(),
				base.popular(), base.graceDays(), base.access(), base.whatsappUrl(), List.of(instructor), base.paymentOptions(),
				base.routinePdf(), base.sections(), base.plannedClasses(), base.plannedExams(), base.discountAmount());
	}

	private int audit(String action, String entityId) {
		Integer count = jdbc().queryForObject("select count(*) from audit_log where action = ? and entity_id = ?", Integer.class,
				action, UUID.fromString(entityId));
		return count == null ? 0 : count;
	}

}
