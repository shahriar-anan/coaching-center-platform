package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffTestSupport.staff;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import com.coachingcenter.api.lms.LmsTestData;
import com.coachingcenter.api.lms.staff.LmsStaffTestSupport.Staff;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** Course categories (contracts section 3): create, rename, order, delete, the refusals, and who may do what. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
@TestPropertySource(properties = "app.courses.enabled=true")
class LmsCategoryIT extends PostgresIntegrationTest {

	private static final String BASE = "/api/v1/staff/lms/categories";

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
	void createRenameAndListInPositionOrder() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String first = create(system, "Maths " + UUID.randomUUID(), "গণিত");
		String second = create(system, "English " + UUID.randomUUID(), "ইংরেজি");

		mockMvc.perform(put(BASE + "/" + second).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"English renamed\",\"titleBn\":\"ইংরেজি\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.titleEn").value("English renamed"));

		MvcResult list = mockMvc.perform(get(BASE).header("Authorization", system.bearer()))
			.andExpect(status().isOk())
			.andReturn();
		List<String> ids = ids(list);
		assertThat(ids.indexOf(first)).isLessThan(ids.indexOf(second));
		assertThat(audit("LMS_CATEGORY_CREATED", first)).isEqualTo(1);
		assertThat(audit("LMS_CATEGORY_UPDATED", second)).isEqualTo(1);
	}

	@Test
	void reorderChangesTheOrder() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String one = create(system, "Order one " + UUID.randomUUID(), "এক");
		String two = create(system, "Order two " + UUID.randomUUID(), "দুই");

		mockMvc.perform(post(BASE + "/order").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"ids\":[\"" + two + "\",\"" + one + "\"]}"))
			.andExpect(status().isNoContent());

		List<String> ids = ids(mockMvc.perform(get(BASE).header("Authorization", system.bearer())).andReturn());
		assertThat(ids.indexOf(two)).isLessThan(ids.indexOf(one));
	}

	@Test
	void aBlankTitleIsRefusedWithTheMessageKey() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"  \",\"titleBn\":\"গণিত\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LMS_REFUSED"))
			.andExpect(jsonPath("$.message").value("courses.errors.titleRequired"));
	}

	@Test
	void updatingAnUnknownCategoryIsNotFound() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(put(BASE + "/" + UUID.randomUUID()).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"X\",\"titleBn\":\"ক\"}"))
			.andExpect(status().isNotFound())
			.andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));
	}

	@Test
	void deleteIsRefusedWhileALiveDraftUsesTheCategory() throws Exception {
		Staff master = staff(jdbc(), passwords, mockMvc, "MASTER_ADMIN");
		String id = create(master, "Used live " + UUID.randomUUID(), "ব্যবহৃত");
		LmsTestData.course(jdbc(), master.id(), LmsTestData.draft("Course", java.math.BigDecimal.ZERO, 3, UUID.fromString(id),
				List.of()), "DRAFT");

		mockMvc.perform(delete(BASE + "/" + id).header("Authorization", master.bearer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.categoryInUse"));
	}

	@Test
	void deleteIsRefusedWhileAStagedRevisionUsesTheCategory() throws Exception {
		Staff master = staff(jdbc(), passwords, mockMvc, "MASTER_ADMIN");
		String id = create(master, "Used staged " + UUID.randomUUID(), "স্টেজড");
		UUID course = LmsTestData.course(jdbc(), master.id(), LmsTestData.draft("Published", java.math.BigDecimal.ZERO, 3, null,
				List.of()), "PUBLISHED");
		jdbc().update("update lms_courses set staged_draft = cast(? as jsonb) where id = ?",
				json.writeValueAsString(LmsTestData.draft("Staged", java.math.BigDecimal.ZERO, 3, UUID.fromString(id), List.of())),
				course);

		mockMvc.perform(delete(BASE + "/" + id).header("Authorization", master.bearer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.categoryInUse"));
	}

	@Test
	void deleteOfAnUnusedCategorySoftDeletesIt() throws Exception {
		Staff master = staff(jdbc(), passwords, mockMvc, "MASTER_ADMIN");
		String id = create(master, "Unused " + UUID.randomUUID(), "অব্যবহৃত");

		mockMvc.perform(delete(BASE + "/" + id).header("Authorization", master.bearer()))
			.andExpect(status().isNoContent());

		assertThat(ids(mockMvc.perform(get(BASE).header("Authorization", master.bearer())).andReturn())).doesNotContain(id);
		Integer rows = jdbc().queryForObject("select count(*) from lms_categories where id = ?", Integer.class, UUID.fromString(id));
		assertThat(rows).isEqualTo(1);
		assertThat(audit("LMS_CATEGORY_DELETED", id)).isEqualTo(1);
	}

	@Test
	void theSystemAdminCanChangeButNotDeleteACategory() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String id = create(system, "Kept " + UUID.randomUUID(), "রাখা");

		mockMvc.perform(delete(BASE + "/" + id).header("Authorization", system.bearer()))
			.andExpect(status().isForbidden());
		mockMvc.perform(get(BASE + "/" + id).header("Authorization", system.bearer())).andExpect(status().isOk());
	}

	@Test
	void instructorsReadButCannotChange() throws Exception {
		Staff master = staff(jdbc(), passwords, mockMvc, "MASTER_ADMIN");
		Staff instructor = staff(jdbc(), passwords, mockMvc, "INSTRUCTOR");
		String id = create(master, "Read only " + UUID.randomUUID(), "পড়া");

		mockMvc.perform(get(BASE).header("Authorization", instructor.bearer())).andExpect(status().isOk());
		mockMvc.perform(post(BASE).header("Authorization", instructor.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"No\",\"titleBn\":\"না\"}"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
		mockMvc.perform(delete(BASE + "/" + id).header("Authorization", instructor.bearer()))
			.andExpect(status().isForbidden());
	}

	@Test
	void aStudentCannotReadTheCategories() throws Exception {
		Staff student = staff(jdbc(), passwords, mockMvc, "STUDENT");
		mockMvc.perform(get(BASE).header("Authorization", student.bearer())).andExpect(status().isForbidden());
	}

	@Test
	void theTableHasAParentColumn() {
		Integer columns = jdbc().queryForObject("select count(*) from information_schema.columns where table_name = 'lms_categories' "
				+ "and column_name = 'parent_id'", Integer.class);
		assertThat(columns).isEqualTo(1);
	}

	@Test
	void aSubcategoryKeepsItsParentAndTheListShowsIt() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String parent = create(system, "Parent " + UUID.randomUUID(), "অভিভাবক");
		String child = createUnder(system, "Child " + UUID.randomUUID(), "শিশু", parent);

		JsonNode rows = json.readTree(mockMvc.perform(get(BASE).header("Authorization", system.bearer())).andReturn()
				.getResponse().getContentAsString());
		assertThat(parentOf(rows, parent)).isNull();
		assertThat(parentOf(rows, child)).isEqualTo(parent);
	}

	@Test
	void aParentThatIsNotLiveIsRefusedOnTheField() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		mockMvc.perform(post(BASE).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Orphan\",\"titleBn\":\"এতিম\",\"parentId\":\"" + UUID.randomUUID() + "\"}"))
			.andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void updateWithoutParentIdKeepsTheParentAndNullMovesItToTheTop() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String parent = create(system, "Keep parent " + UUID.randomUUID(), "রাখা");
		String child = createUnder(system, "Keep child " + UUID.randomUUID(), "শিশু", parent);

		mockMvc.perform(put(BASE + "/" + child).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Renamed child\",\"titleBn\":\"নতুন\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.parentId").value(parent));

		mockMvc.perform(put(BASE + "/" + child).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Renamed child\",\"titleBn\":\"নতুন\",\"parentId\":null}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.parentId").value(nullValue()));
	}

	@Test
	void aMoveIntoItsOwnBranchIsRefusedAsACycle() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String top = create(system, "Cycle top " + UUID.randomUUID(), "চক্র");
		String middle = createUnder(system, "Cycle middle " + UUID.randomUUID(), "মধ্য", top);
		String bottom = createUnder(system, "Cycle bottom " + UUID.randomUUID(), "নিচ", middle);

		mockMvc.perform(put(BASE + "/" + top).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Cycle top\",\"titleBn\":\"চক্র\",\"parentId\":\"" + bottom + "\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LMS_REFUSED"))
			.andExpect(jsonPath("$.message").value("courses.errors.categoryCycle"));
		mockMvc.perform(put(BASE + "/" + top).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Cycle top\",\"titleBn\":\"চক্র\",\"parentId\":\"" + top + "\"}"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.categoryCycle"));
	}

	@Test
	void aMovedCategoryGoesToTheEndOfTheNewSiblings() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String parent = create(system, "Move parent " + UUID.randomUUID(), "স্থানান্তর");
		createUnder(system, "Already here " + UUID.randomUUID(), "আগে", parent);
		String mover = create(system, "Mover " + UUID.randomUUID(), "সরানো");

		mockMvc.perform(put(BASE + "/" + mover).header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"Mover\",\"titleBn\":\"সরানো\",\"parentId\":\"" + parent + "\"}"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.position").value(1));
	}

	@Test
	void aParentWithALiveSubcategoryCannotBeDeletedUntilItIsGone() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		Staff master = staff(jdbc(), passwords, mockMvc, "MASTER_ADMIN");
		String parent = create(system, "Has kids " + UUID.randomUUID(), "সন্তান");
		String child = createUnder(system, "Kid " + UUID.randomUUID(), "সন্তান", parent);

		mockMvc.perform(delete(BASE + "/" + parent).header("Authorization", master.bearer()))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.categoryHasChildren"));

		mockMvc.perform(delete(BASE + "/" + child).header("Authorization", master.bearer())).andExpect(status().isNoContent());
		mockMvc.perform(delete(BASE + "/" + parent).header("Authorization", master.bearer())).andExpect(status().isNoContent());
	}

	@Test
	void reorderOnlyChangesTheSiblingsUnderThatParent() throws Exception {
		Staff system = staff(jdbc(), passwords, mockMvc, "SYSTEM_ADMIN");
		String parent = create(system, "Sort parent " + UUID.randomUUID(), "সাজানো");
		String first = createUnder(system, "Sort one " + UUID.randomUUID(), "এক", parent);
		String second = createUnder(system, "Sort two " + UUID.randomUUID(), "দুই", parent);

		mockMvc.perform(post(BASE + "/order").header("Authorization", system.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"parentId\":\"" + parent + "\",\"ids\":[\"" + second + "\",\"" + first + "\"]}"))
			.andExpect(status().isNoContent());

		List<String> ids = ids(mockMvc.perform(get(BASE).header("Authorization", system.bearer())).andReturn());
		assertThat(ids.indexOf(second)).isLessThan(ids.indexOf(first));
		Integer secondPosition = jdbc().queryForObject("select position from lms_categories where id = ?", Integer.class,
				UUID.fromString(second));
		assertThat(secondPosition).isZero();
	}

	private String createUnder(Staff by, String titleEn, String titleBn, String parentId) throws Exception {
		MvcResult result = mockMvc.perform(post(BASE).header("Authorization", by.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"" + titleEn + "\",\"titleBn\":\"" + titleBn + "\",\"parentId\":\"" + parentId + "\"}"))
			.andExpect(status().isCreated())
			.andReturn();
		return json.readTree(result.getResponse().getContentAsString()).get("id").asText();
	}

	private static String parentOf(JsonNode rows, String id) {
		for (JsonNode row : rows) {
			if (row.get("id").asText().equals(id)) {
				return row.get("parentId").isNull() ? null : row.get("parentId").asText();
			}
		}
		throw new AssertionError("no category " + id);
	}

	private String create(Staff by, String titleEn, String titleBn) throws Exception {
		MvcResult result = mockMvc.perform(post(BASE).header("Authorization", by.bearer())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"titleEn\":\"" + titleEn + "\",\"titleBn\":\"" + titleBn + "\"}"))
			.andExpect(status().isCreated())
			.andReturn();
		return json.readTree(result.getResponse().getContentAsString()).get("id").asText();
	}

	private List<String> ids(MvcResult result) throws Exception {
		JsonNode rows = json.readTree(result.getResponse().getContentAsString());
		List<String> ids = new java.util.ArrayList<>();
		for (JsonNode row : rows) {
			ids.add(row.get("id").asText());
		}
		return ids;
	}

	private int audit(String action, String entityId) {
		Integer count = jdbc().queryForObject("select count(*) from audit_log where action = ? and entity_id = ?", Integer.class,
				action, UUID.fromString(entityId));
		return count == null ? 0 : count;
	}

}
