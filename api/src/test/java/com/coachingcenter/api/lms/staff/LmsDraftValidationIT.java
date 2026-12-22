package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.classItem;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.draft;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.section;
import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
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

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsOptionPart;
import com.coachingcenter.api.lms.LmsPaymentOption;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.ObjectMapper;

/** The rules a draft must meet on save (plan section 9; contracts section 2): the preview's refusals and the API's own checks. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsDraftValidationIT extends PostgresIntegrationTest {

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
	void aClassWithAShortVideoIdIsRejectedWithItsField() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		save(system, course, draft("Short id", BigDecimal.ZERO, List.of(section(classItem("short")))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("videoId"));
	}

	@Test
	void aClassWithoutAVideoIsFineInADraftButNotInAPublishedCourse() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID draftCourse = newDraft(system);
		save(system, draftCourse, draft("No video yet", BigDecimal.ZERO, List.of(section(classItem(null)))))
			.andExpect(status().isOk());

		LmsCourseDraft live = draft("Live", BigDecimal.valueOf(10), List.of(section(classItem("dQw4w9WgXcQ"))));
		UUID published = LmsTestData.course(jdbc(), system.id(), live, "PUBLISHED");
		save(system, published, draft("Live", BigDecimal.valueOf(10), List.of(section(classItem(null)))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("videoId"));
	}

	@Test
	void duplicateIdsAreRejected() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		LmsItemDraft item = classItem("dQw4w9WgXcQ");
		save(system, course, draft("Twice", BigDecimal.ZERO, List.of(section(item, item))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("sections"));
	}

	@Test
	void anIdThatIsNotAUuidIsRejected() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		String body = "{\"titleEn\":\"Bad id\",\"titleBn\":\"খারাপ\",\"price\":0,\"access\":{\"kind\":\"NONE\"},\"sections\":"
				+ "[{\"id\":\"not-a-uuid\",\"titleEn\":\"S\",\"titleBn\":\"স\",\"items\":[]}]}";
		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON).content(body))
			.andExpect(status().isBadRequest());
	}

	@Test
	void theMoneyAndOptionRulesAreRefusedWithTheirMessageKeys() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		save(system, course, draft("Negative", BigDecimal.valueOf(-5), List.of()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.priceNegative"));

		LmsPaymentOption oneLeg = new LmsPaymentOption(UUID.randomUUID(), "Only one", "একটি",
				List.of(new LmsOptionPart(1, BigDecimal.valueOf(100), 0, null)));
		save(system, course, withOptions(draft("One part", BigDecimal.valueOf(1000), List.of()), List.of(oneLeg)))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.optionTwoParts"));

		save(system, course, withOptions(draft("Free with options", BigDecimal.ZERO, List.of()), List.of(oneLeg)))
			.andExpect(status().isConflict());

		LmsPaymentOption noId = new LmsPaymentOption(null, "No id", "আইডি নেই",
				List.of(new LmsOptionPart(1, BigDecimal.valueOf(500), 0, null), new LmsOptionPart(2, BigDecimal.valueOf(500), 30, null)));
		save(system, course, withOptions(draft("No id", BigDecimal.valueOf(1000), List.of()), List.of(noId)))
			.andExpect(status().isBadRequest());
	}

	@Test
	void aCoverThatIsNotAnUploadedPictureIsRejected() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		save(system, course, withCover(draft("Cover", BigDecimal.ZERO, List.of()), "/api/v1/public/lms/files/not-uploaded"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("coverUrl"));
	}

	@Test
	void anExamItemMustPointAtAPublishedExamOrPackage() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		LmsExamRef missing = new LmsExamRef(UUID.randomUUID(), "EXAM", "Missing", "নেই", null, null, null, null);
		LmsItemDraft exam = new LmsItemDraft(UUID.randomUUID(), LmsItemKind.EXAM, "Exam", "পরীক্ষা", false, null, null, null, null,
				null, true, "", "", missing, null, List.of());
		save(system, course, draft("Exam", BigDecimal.ZERO, List.of(section(exam))))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("exam"));
	}

	@Test
	void anInstructorProfileThatDoesNotExistIsRejected() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = newDraft(system);
		LmsCourseDraft base = draft("Teachers", BigDecimal.ZERO, List.of());
		LmsCourseDraft withTeacher = new LmsCourseDraft(base.titleEn(), base.titleBn(), base.summaryEn(), base.summaryBn(),
				base.descriptionEn(), base.descriptionBn(), base.categoryId(), base.coverUrl(), base.price(), base.discountPercent(),
				base.discountEndsAt(), base.popular(), base.graceDays(), base.access(), base.whatsappUrl(),
				List.of(UUID.randomUUID()), base.paymentOptions(), base.routinePdf(), base.sections(), base.plannedClasses(), base.plannedExams(), base.discountAmount());
		save(system, course, withTeacher)
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("instructorIds"));
	}

	/** A course in DRAFT status for the system admin to save into. */
	private UUID newDraft(Staff system) {
		return LmsTestData.course(jdbc(), system.id(), draft("Draft", BigDecimal.ZERO, List.of()), "DRAFT");
	}

	private org.springframework.test.web.servlet.ResultActions save(Staff by, UUID course, LmsCourseDraft body) throws Exception {
		return mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", by.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

	private static LmsCourseDraft withOptions(LmsCourseDraft base, List<LmsPaymentOption> options) {
		return new LmsCourseDraft(base.titleEn(), base.titleBn(), base.summaryEn(), base.summaryBn(), base.descriptionEn(),
				base.descriptionBn(), base.categoryId(), base.coverUrl(), base.price(), base.discountPercent(), base.discountEndsAt(),
				base.popular(), base.graceDays(), base.access(), base.whatsappUrl(), base.instructorIds(), options, base.routinePdf(),
				base.sections(), base.plannedClasses(), base.plannedExams(), base.discountAmount());
	}

	private static LmsCourseDraft withCover(LmsCourseDraft base, String cover) {
		return new LmsCourseDraft(base.titleEn(), base.titleBn(), base.summaryEn(), base.summaryBn(), base.descriptionEn(),
				base.descriptionBn(), base.categoryId(), cover, base.price(), base.discountPercent(), base.discountEndsAt(),
				base.popular(), base.graceDays(), base.access(), base.whatsappUrl(), base.instructorIds(), base.paymentOptions(),
				base.routinePdf(), base.sections(), base.plannedClasses(), base.plannedExams(), base.discountAmount());
	}

}
