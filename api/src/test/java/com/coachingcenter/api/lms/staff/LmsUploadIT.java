package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsPdfRef;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.ObjectMapper;

/** Course uploads (contracts section 3): PDF and picture uploads, their limits and kinds, and who reads them. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsUploadIT extends PostgresIntegrationTest {

	private static final String UPLOADS = "/api/v1/staff/lms/uploads";

	private static final byte[] PDF = "%PDF-1.4\n% a small test file\n".getBytes(StandardCharsets.US_ASCII);

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private LmsDrafts drafts;

	private JdbcTemplate jdbc() {
		return new JdbcTemplate(dataSource);
	}

	@Test
	void aPdfIsStoredAndOnlyStaffReadIt() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		MvcResult upload = mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "Routine week 1.pdf",
				"application/pdf", PDF)).param("kind", "PDF").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.name").value("Routine week 1.pdf"))
			.andExpect(jsonPath("$.byteSize").value(PDF.length))
			.andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.startsWith("/api/v1/staff/lms/files/")))
			.andReturn();
		var body = json.readTree(upload.getResponse().getContentAsString());
		String storedName = body.get("storedName").asText();
		String url = body.get("url").asText();
		assertThat(url).endsWith(storedName);

		mockMvc.perform(get(url).header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(header().string("Content-Type", "application/pdf"));
		mockMvc.perform(get(url)).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/v1/public/lms/files/" + storedName)).andExpect(status().isNotFound());
	}

	@Test
	void aFileThatIsNotAPdfIsRefused() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "fake.pdf", "application/pdf",
				"just some text".getBytes(StandardCharsets.US_ASCII))).param("kind", "PDF").header("Authorization", system.bearer()))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void aPictureIsServedPublicly() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		MvcResult upload = mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "cover.png", "image/png",
				LmsStaffTestSupport.png(64, 48))).param("kind", "IMAGE").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.url").value(org.hamcrest.Matchers.startsWith("/api/v1/public/lms/files/")))
			.andReturn();
		String url = json.readTree(upload.getResponse().getContentAsString()).get("url").asText();

		mockMvc.perform(get(url))
			.andExpect(status().isOk())
			.andExpect(header().string("Content-Type", "image/jpeg"))
			.andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("max-age")));
	}

	@Test
	void aPictureOverFiveMegabytesIsTooLarge() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "big.png", "image/png",
				new byte[5 * 1024 * 1024 + 1])).param("kind", "IMAGE").header("Authorization", system.bearer()))
			.andExpect(status().isPayloadTooLarge())
			.andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"));
	}

	@Test
	void anUnknownKindIsRefused() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "x.pdf", "application/pdf", PDF))
			.param("kind", "VIDEO").header("Authorization", system.bearer()))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("kind"));
	}

	@Test
	void aStudentCannotUpload() throws Exception {
		Staff student = staff(jdbc(), passwords, mockMvc, "STUDENT");
		mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", "x.pdf", "application/pdf", PDF))
			.param("kind", "PDF").header("Authorization", student.bearer()))
			.andExpect(status().isForbidden());
	}

	@Test
	void anUnknownStoredFileIsNotFound() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(get("/api/v1/staff/lms/files/" + UUID.randomUUID()).header("Authorization", system.bearer()))
			.andExpect(status().isNotFound());
	}

	@Test
	void anInstructorReadsOnlyTheFilesOfCoursesTheyTeach() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		UUID profile = UUID.randomUUID();
		jdbc().update("insert into lms_instructors (id, name_en, name_bn, user_id) values (?, 'Teacher', 'শিক্ষক', ?)", profile,
				instructor.id());
		String mine = uploadPdf(system, "Mine.pdf");
		String theirs = uploadPdf(system, "Theirs.pdf");
		String staged = uploadPdf(system, "Staged.pdf");
		String orphan = uploadPdf(system, "Orphan.pdf");

		// Their course: the profile is named in the live version, and a material of it is the file.
		LmsTestData.course(jdbc(), system.id(), taught(profile, mine), "PUBLISHED");
		// Someone else's course holds the other file.
		LmsTestData.course(jdbc(), system.id(), routineOf(List.of(), theirs), "PUBLISHED");
		// A course whose staged revision names the profile and holds the file; the live version names nobody.
		UUID stagedCourse = LmsTestData.course(jdbc(), system.id(), routineOf(List.of(), null), "PUBLISHED");
		drafts.writeStaged(stagedCourse, routineOf(List.of(profile), staged));

		mockMvc.perform(get(staffUrl(mine)).header("Authorization", instructor.bearer())).andExpect(status().isOk());
		mockMvc.perform(get(staffUrl(staged)).header("Authorization", instructor.bearer())).andExpect(status().isOk());
		mockMvc.perform(get(staffUrl(theirs)).header("Authorization", instructor.bearer())).andExpect(status().isForbidden());
		// A file no course holds is refused to an Instructor, and anyone with LMS_EDIT still reads it.
		mockMvc.perform(get(staffUrl(orphan)).header("Authorization", instructor.bearer())).andExpect(status().isForbidden());
		mockMvc.perform(get(staffUrl(theirs)).header("Authorization", system.bearer())).andExpect(status().isOk());
		mockMvc.perform(get(staffUrl(orphan)).header("Authorization", system.bearer())).andExpect(status().isOk());
	}

	/** Uploads a PDF and returns its stored name. */
	private String uploadPdf(Staff system, String name) throws Exception {
		MvcResult upload = mockMvc.perform(multipart(UPLOADS).file(new MockMultipartFile("file", name, "application/pdf", PDF))
			.param("kind", "PDF").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andReturn();
		return json.readTree(upload.getResponse().getContentAsString()).get("storedName").asText();
	}

	private static String staffUrl(String storedName) {
		return "/api/v1/staff/lms/files/" + storedName;
	}

	/** A course draft that names the instructor profiles and has the stored file as its routine PDF (none when null). */
	private static LmsCourseDraft routineOf(List<UUID> instructors, String storedName) {
		LmsPdfRef routine = storedName == null ? null : new LmsPdfRef("Routine.pdf", PDF.length, true, storedName);
		return new LmsCourseDraft("Files", "ফাইল", "", "", "", "", null, null, BigDecimal.ZERO, null, null, false, 3,
				new LmsAccessRule(LmsAccessKind.NONE, null, null), null, instructors, List.of(), routine, List.of(), null, null, null);
	}

	/** A course draft that names the instructor profile and has the stored file as a material of its section. */
	private static LmsCourseDraft taught(UUID profile, String storedName) {
		LmsItemDraft material = new LmsItemDraft(UUID.randomUUID(), LmsItemKind.MATERIAL, "Notes", "নোট", true, null, null, null,
				null, null, true, "", "", null, new LmsPdfRef("Notes.pdf", PDF.length, true, storedName), List.of());
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", List.of(material));
		return new LmsCourseDraft("Taught", "পড়ানো", "", "", "", "", null, null, BigDecimal.ZERO, null, null, false, 3,
				new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(profile), List.of(), null, List.of(section), null, null, null);
	}

}
