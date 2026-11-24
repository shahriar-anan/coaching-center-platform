package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.ObjectMapper;

/** Instructor profiles and the staff accounts they link to (contracts section 3): create, update, links, photos, refusals. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsInstructorIT extends PostgresIntegrationTest {

	private static final String BASE = "/api/v1/staff/lms/instructors";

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
	void createAndUpdateAProfile() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String name = "Teacher " + UUID.randomUUID();
		MvcResult created = mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"" + name + "\",\"nameBn\":\"শিক্ষক\",\"bioEn\":\"Teaches maths\",\"bioBn\":\"\"}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.nameEn").value(name))
			.andExpect(jsonPath("$.photoUrl").doesNotExist())
			.andReturn();
		String id = json.readTree(created.getResponse().getContentAsString()).get("id").asText();

		mockMvc.perform(put(BASE + "/" + id).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"" + name + "\",\"nameBn\":\"শিক্ষক\",\"bioEn\":\"Teaches physics\",\"bioBn\":\"পদার্থ\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.bioEn").value("Teaches physics"));

		assertThat(audit("LMS_INSTRUCTOR_CREATED", id)).isEqualTo(1);
		assertThat(audit("LMS_INSTRUCTOR_UPDATED", id)).isEqualTo(1);
	}

	@Test
	void aBlankNameIsRefused() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"\",\"nameBn\":\"শিক্ষক\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.nameRequired"));
	}

	@Test
	void updatingAnUnknownProfileIsNotFound() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(put(BASE + "/" + UUID.randomUUID()).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"A\",\"nameBn\":\"ক\"}"))
			.andExpect(status().isNotFound());
	}

	@Test
	void aProfileLinksAnActiveInstructorAccountAndShowsItsName() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID account = LmsTestData.user(jdbc(), "INSTRUCTOR");
		jdbc().update("insert into admin_profiles (user_id, full_name) values (?, ?)", account, "Adv. Test Account");

		MvcResult created = mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"Linked\",\"nameBn\":\"যুক্ত\",\"userId\":\"" + account + "\"}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.userId").value(account.toString()))
			.andExpect(jsonPath("$.userName").value("Adv. Test Account"))
			.andReturn();
		assertThat(json.readTree(created.getResponse().getContentAsString()).get("id").asText()).isNotBlank();

		mockMvc.perform(get("/api/v1/staff/lms/instructor-accounts").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[?(@.id == '" + account + "')].name").value("Adv. Test Account"));
	}

	@Test
	void aStudentCannotBeLinkedAsAnInstructor() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID student = LmsTestData.user(jdbc(), "STUDENT");
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"Not staff\",\"nameBn\":\"না\",\"userId\":\"" + student + "\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void anInactiveInstructorAccountIsNotOfferedAndCannotBeLinked() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID inactive = UUID.randomUUID();
		jdbc().update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, 'x', 'INSTRUCTOR', 'INACTIVE', now(), now())
				""", inactive, LmsStaffTestSupport.phone(inactive), inactive + "@lms-test.example.com");

		mockMvc.perform(get("/api/v1/staff/lms/instructor-accounts").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[?(@.id == '" + inactive + "')]").isEmpty());
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"Off\",\"nameBn\":\"বন্ধ\",\"userId\":\"" + inactive + "\"}"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void aPhotoUploadedFirstIsServedPublicly() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		MvcResult upload = mockMvc.perform(multipart("/api/v1/staff/lms/uploads").file(
				new MockMultipartFile("file", "teacher.png", "image/png", LmsStaffTestSupport.png(40, 40)))
			.param("kind", "IMAGE").header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andReturn();
		String photo = json.readTree(upload.getResponse().getContentAsString()).get("url").asText();

		MvcResult created = mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"Photo\",\"nameBn\":\"ছবি\",\"photoUrl\":\"" + photo + "\"}"))
			.andExpect(status().isCreated())
			.andExpect(jsonPath("$.photoUrl").value(photo))
			.andReturn();
		assertThat(json.readTree(created.getResponse().getContentAsString()).get("photoUrl").asText()).isEqualTo(photo);

		mockMvc.perform(get(photo)).andExpect(status().isOk()).andExpect(header().string("Content-Type", "image/jpeg"));
	}

	@Test
	void aPhotoThatIsNotAnUploadedPictureIsRefused() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"Bad\",\"nameBn\":\"খারাপ\",\"photoUrl\":\"/api/v1/public/lms/files/not-a-file\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.fieldErrors[0].field").value("photoUrl"));
	}

	@Test
	void instructorsCannotChangeProfiles() throws Exception {
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		mockMvc.perform(post(BASE).header("Authorization", instructor.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nameEn\":\"No\",\"nameBn\":\"না\"}"))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/staff/lms/instructor-accounts").header("Authorization", instructor.bearer()))
			.andExpect(status().isForbidden());
	}

	private int audit(String action, String entityId) {
		Integer count = jdbc().queryForObject("select count(*) from audit_log where action = ? and entity_id = ?", Integer.class,
				action, UUID.fromString(entityId));
		return count == null ? 0 : count;
	}

}
