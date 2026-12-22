package com.coachingcenter.api.lms.learn;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.JwtService;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The helpers the learn tests share: a Master Admin who makes courses, a student with a token, drafts with items, and the JSON of a
 * response. Concrete tests carry their own {@code @SpringBootTest(properties = "app.courses.enabled=true")} and {@code @AutoConfigureMockMvc}.
 * Tokens are issued for the test users directly, as a login would issue them.
 */
public abstract class LearnTestSupport extends PostgresIntegrationTest {

	@Autowired
	protected MockMvc mockMvc;

	@Autowired
	protected DataSource dataSource;

	@Autowired
	protected ObjectMapper json;

	@Autowired
	protected JwtService jwt;

	protected JdbcTemplate jdbc;

	protected UUID admin;

	protected UUID student;

	/** Creates the Master Admin and one student. Call from a {@code @BeforeEach}. */
	protected void setUpUsers() {
		jdbc = new JdbcTemplate(dataSource);
		admin = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
	}

	protected String tokenOf(UUID user, Role role) {
		return jwt.issue(user, role);
	}

	protected String studentToken() {
		return tokenOf(student, Role.STUDENT);
	}

	protected ResultActions asStudent(MockHttpServletRequestBuilder request) throws Exception {
		return mockMvc.perform(request.header("Authorization", "Bearer " + studentToken()));
	}

	protected ResultActions asToken(MockHttpServletRequestBuilder request, String token) throws Exception {
		return mockMvc.perform(request.header("Authorization", "Bearer " + token));
	}

	protected JsonNode body(ResultActions result) throws Exception {
		MvcResult mvc = result.andReturn();
		return json.readTree(mvc.getResponse().getContentAsString());
	}

	/** A course in the database as the Master Admin's, with its items indexed as a publish does. */
	protected UUID publish(LmsCourseDraft draft) {
		return saved(draft, "PUBLISHED");
	}

	protected UUID saved(LmsCourseDraft draft, String status) {
		UUID id = LmsTestData.course(jdbc, admin, draft, status);
		if (!"DRAFT".equals(status)) {
			LmsTestData.indexItems(jdbc, id, draft);
		}
		return id;
	}

	/** An item of a draft: a class (with a video id), an exam or a material; free or paid; opening at an instant or at once. */
	protected static LmsItemDraft item(LmsItemKind kind, boolean free, Instant availableFrom, String videoId, Integer minutes) {
		return new LmsItemDraft(UUID.randomUUID(), kind, kind.name() + " title", "শিরোনাম", free, availableFrom, "YOUTUBE", videoId,
				null, minutes, true, "Notes for the item", "আইটেমের নোট", null, null, List.of());
	}

	/** A course draft with one section of the given items, a fixed set of texts, and no access end. */
	protected static LmsCourseDraft draft(String titleEn, String titleBn, String summaryEn, String summaryBn, BigDecimal price,
			Integer discountPercent, Instant discountEndsAt, UUID categoryId, List<LmsItemDraft> items) {
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", items);
		return new LmsCourseDraft(titleEn, titleBn, summaryEn, summaryBn, "Description", "বিবরণ", categoryId, null, price,
				discountPercent, discountEndsAt, false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(),
				List.of(), null, List.of(section), null, null, null);
	}

	protected static LmsCourseDraft draft(String titleEn, BigDecimal price, List<LmsItemDraft> items) {
		return draft(titleEn, "কোর্স", "Summary", "সারাংশ", price, null, null, null, items);
	}

}
