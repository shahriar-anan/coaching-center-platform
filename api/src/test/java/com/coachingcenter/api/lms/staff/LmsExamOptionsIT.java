package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** The exam picker (contracts section 3): published exams and packages whose title matches; drafts are left out; packages count exams. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsExamOptionsIT extends PostgresIntegrationTest {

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
	void publishedExamsAndPackagesMatchByTitleAndPackagesCountTheirExams() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String token = "Picker" + UUID.randomUUID().toString().substring(0, 8);
		UUID category = UUID.randomUUID();
		jdbc().update("insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)"
				+ " values (?, 'Category', 'বিভাগ', 0, now(), now())", category);

		UUID published = exam(category, token + " mock", "PUBLISHED");
		UUID draft = exam(category, token + " unfinished", "DRAFT");
		UUID package1 = UUID.randomUUID();
		jdbc().update("insert into live_exam_modules (id, category_id, title_en, title_bn, description_en, description_bn,"
				+ " access_mode, status, finally_saved, position, created_at, updated_at)"
				+ " values (?, ?, ?, 'প্যাকেজ', '', '', 'MANUAL', 'PUBLISHED', true, 0, now(), now())", package1, category,
				token + " package");
		jdbc().update("insert into live_exam_package_exams (id, module_id, exam_id, position, added_at) values (?, ?, ?, 0, now())",
				UUID.randomUUID(), package1, published);
		jdbc().update("insert into live_exam_package_exams (id, module_id, exam_id, position, added_at) values (?, ?, ?, 1, now())",
				UUID.randomUUID(), package1, draft);

		MvcResult result = mockMvc.perform(get("/api/v1/staff/lms/exam-options").param("q", token)
			.header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andReturn();
		JsonNode rows = json.readTree(result.getResponse().getContentAsString());

		boolean sawExam = false;
		boolean sawPackage = false;
		for (JsonNode row : rows) {
			String id = row.get("id").asText();
			assertThat(id).isNotEqualTo(draft.toString());
			if (id.equals(published.toString())) {
				sawExam = true;
				assertThat(row.get("scope").asText()).isEqualTo("EXAM");
				assertThat(row.get("type").asText()).isEqualTo("MCQ");
			}
			if (id.equals(package1.toString())) {
				sawPackage = true;
				assertThat(row.get("scope").asText()).isEqualTo("PACKAGE");
				// Both exams are members (the picker counts memberships, whatever each exam's own status).
				assertThat(row.get("examCount").asInt()).isEqualTo(2);
			}
		}
		assertThat(sawExam).isTrue();
		assertThat(sawPackage).isTrue();
	}

	@Test
	void aTitleWithWildcardsMatchesItself() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String token = "Wild" + UUID.randomUUID().toString().substring(0, 8);
		UUID category = UUID.randomUUID();
		jdbc().update("insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)"
				+ " values (?, 'Category', 'বিভাগ', 0, now(), now())", category);
		UUID wild = exam(category, token + " 100%_sure", "PUBLISHED");
		UUID plain = exam(category, token + " 1000 sure", "PUBLISHED");

		assertThat(examIds(system, token + " 100%_")).contains(wild.toString()).doesNotContain(plain.toString());
	}

	@Test
	void aSearchListsTheNewestFirstAndMatchesBanglaAndUpperCase() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String token = "Newest" + UUID.randomUUID().toString().substring(0, 8);
		UUID category = UUID.randomUUID();
		jdbc().update("insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)"
				+ " values (?, 'Category', 'বিভাগ', 0, now(), now())", category);
		UUID older = exam(category, token + " older", "PUBLISHED");
		UUID newer = exam(category, token + " newer", "PUBLISHED");
		jdbc().update("update live_exams set created_at = now() - interval '2 days' where id = ?", older);
		String banglaToken = "পরীক্ষা" + token;
		UUID bangla = exam(category, "Bangla " + token, "PUBLISHED");
		jdbc().update("update live_exams set title_bn = ? where id = ?", banglaToken + " বাংলা", bangla);

		// Upper case search text still finds the English titles; the older one is listed after the newer.
		List<String> ids = examIds(system, token.toUpperCase());
		assertThat(ids.indexOf(newer.toString())).isGreaterThanOrEqualTo(0);
		assertThat(ids.indexOf(older.toString())).isGreaterThan(ids.indexOf(newer.toString()));

		// The Bangla title matches too.
		assertThat(examIds(system, banglaToken)).contains(bangla.toString());
	}

	private List<String> examIds(Staff staff, String query) throws Exception {
		MvcResult result = mockMvc.perform(get("/api/v1/staff/lms/exam-options").param("q", query)
			.header("Authorization", staff.bearer()))
			.andExpect(status().isOk())
			.andReturn();
		List<String> ids = new ArrayList<>();
		for (JsonNode row : json.readTree(result.getResponse().getContentAsString())) {
			ids.add(row.get("id").asText());
		}
		return ids;
	}

	@Test
	void instructorsCannotPickExams() throws Exception {
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		mockMvc.perform(get("/api/v1/staff/lms/exam-options").param("q", "a").header("Authorization", instructor.bearer()))
			.andExpect(status().isForbidden());
	}

	private UUID exam(UUID category, String title, String status) {
		UUID id = UUID.randomUUID();
		jdbc().update("insert into live_exams (id, module_id, category_id, exam_type, title_en, title_bn, description_en,"
				+ " description_bn, rules_en, rules_bn, paper_language, live_at, ends_at, duration_minutes, mode, status,"
				+ " finally_saved, pass_percent, answers_changeable, is_free, access_days, published_at, created_at,"
				+ " updated_at) values (?, null, ?, 'MCQ', ?, 'পরীক্ষা', '', '', '', '', 'BN', now() - interval '1 day',"
				+ " now() + interval '1 day', 30, 'LIVE', ?, true, 50, true, true, null, now(), now(), now())",
				id, category, title, status);
		return id;
	}

}
