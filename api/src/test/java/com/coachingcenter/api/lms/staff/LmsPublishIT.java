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

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.ObjectMapper;

/** Publishing (plan section 9): a draft goes live, a staged revision goes live with a change log, and the item index keeps what it had. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsPublishIT extends PostgresIntegrationTest {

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
	void aDraftWithItemsPublishesAndIndexesItsItems() throws Exception {
		String master = "Bearer " + bootstrapMasterToken(mockMvc);
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		LmsItemDraft first = classItem("dQw4w9WgXcQ");
		LmsItemDraft second = classItem("aqz-KE-bpKQ");
		UUID course = LmsTestData.course(jdbc(), system.id(), draft("To publish", BigDecimal.valueOf(300), List.of()), "DRAFT");
		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(draft("To publish", BigDecimal.valueOf(300), List.of(section(first, second))))))
			.andExpect(status().isOk());

		mockMvc.perform(post(BASE + "/" + course + "/publish").header("Authorization", system.bearer()))
			.andExpect(status().isForbidden());
		mockMvc.perform(post(BASE + "/" + course + "/publish").header("Authorization", master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("PUBLISHED"))
			.andExpect(jsonPath("$.publishedAt").isNotEmpty());

		assertThat(indexed(course, false)).containsExactlyInAnyOrder(first.id(), second.id());
	}

	@Test
	void publishingAnEmptyDraftIsRefused() throws Exception {
		String master = "Bearer " + bootstrapMasterToken(mockMvc);
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		UUID course = LmsTestData.course(jdbc(), system.id(), draft("Empty", BigDecimal.valueOf(10), List.of()), "DRAFT");
		mockMvc.perform(post(BASE + "/" + course + "/publish").header("Authorization", master))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.publishEmpty"));
	}

	@Test
	void aStagedRevisionPublishesWithItsChangeLogAndKeepsRemovedItemsInTheIndex() throws Exception {
		String master = "Bearer " + bootstrapMasterToken(mockMvc);
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		LmsItemDraft keep = classItem("dQw4w9WgXcQ");
		LmsItemDraft removed = classItem("aqz-KE-bpKQ");
		LmsItemDraft added = classItem("9bZkp7q19f0");
		UUID course = LmsTestData.course(jdbc(), system.id(), draft("Before", BigDecimal.valueOf(900), List.of(section(keep, removed))),
				"PUBLISHED");
		LmsTestData.indexItems(jdbc(), course, draft("Before", BigDecimal.valueOf(900), List.of(section(keep, removed))));

		LmsCourseDraft staged = draft("After", BigDecimal.valueOf(900), List.of(section(keep, added)));
		mockMvc.perform(put(BASE + "/" + course + "/draft").header("Authorization", master)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(staged)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.changes[?(@.key == 'fields.titleEn')]").isNotEmpty())
			.andExpect(jsonPath("$.changes[?(@.key == 'itemAdded')]").isNotEmpty())
			.andExpect(jsonPath("$.changes[?(@.key == 'itemRemoved')]").isNotEmpty());

		mockMvc.perform(post(BASE + "/" + course + "/publish").header("Authorization", master))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.staged").doesNotExist())
			.andExpect(jsonPath("$.live.titleEn").value("After"));

		Integer logs = jdbc().queryForObject("select count(*) from lms_change_log where course_id = ?", Integer.class, course);
		assertThat(logs).isEqualTo(1);
		assertThat(indexed(course, false)).containsExactlyInAnyOrder(keep.id(), added.id());
		assertThat(indexed(course, true)).containsExactly(removed.id());
	}

	@Test
	void publishingWithNothingStagedIsRefused() throws Exception {
		String master = "Bearer " + bootstrapMasterToken(mockMvc);
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		LmsCourseDraft live = draft("Nothing waiting", BigDecimal.valueOf(50), List.of(section(classItem("dQw4w9WgXcQ"))));
		UUID course = LmsTestData.course(jdbc(), system.id(), live, "PUBLISHED");
		mockMvc.perform(post(BASE + "/" + course + "/publish").header("Authorization", master))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.nothingToPublish"));
	}

	/** The item ids indexed for a course: the live ones (removed false) or the ones that were taken out (removed true). */
	private List<UUID> indexed(UUID course, boolean removed) {
		return jdbc().queryForList("select id from lms_items where course_id = ? and removed_at is "
				+ (removed ? "not null" : "null"), UUID.class, course);
	}

}
