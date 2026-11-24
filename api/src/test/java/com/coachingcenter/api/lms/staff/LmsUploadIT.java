package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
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

}
