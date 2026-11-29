package com.coachingcenter.api.lms.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * Student Q&amp;A (plan D16): asking on an open class only, the text limits, 10 questions a Dhaka day (deleted ones count), reading
 * while locked, hidden questions seen by their author only, and deleting only an own unanswered question.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsQuestionIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	private JdbcTemplate jdbc;

	private CommunityTestSupport support;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		support = new CommunityTestSupport(jdbc, passwords, mockMvc, json);
	}

	@Test
	void aStudentAsksOnAnOpenClassAndSeesTheQuestionWithTheDailyCountDown() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		String token = support.token(student);

		send("/api/v1/me/lms/items/" + free.id() + "/questions", token, Map.of("body", "  What is a lens?  "))
			.andExpect(status().isNoContent());

		assertThat(support.count("select count(*) from lms_questions where item_id = ? and body = 'What is a lens?'", free.id()))
			.isEqualTo(1);
		mockMvc.perform(get("/api/v1/me/lms/items/" + free.id() + "/questions").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.questions.length()").value(1))
			.andExpect(jsonPath("$.questions[0].mine").value(true))
			.andExpect(jsonPath("$.questions[0].authorName").value("Rahim Test"))
			.andExpect(jsonPath("$.remainingToday").value(9));
	}

	@Test
	void askingOnAClassThatIsNotOpenIsRefused() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID buyer = support.user("STUDENT");
		UUID overdue = support.user("STUDENT");
		LmsItemDraft paid = LmsTestData.classItem(false);
		UUID course = support.course(master, support.draft(List.of(), paid));
		support.enrolmentDueDaysAgo(course, overdue, master, 30);

		send("/api/v1/me/lms/items/" + paid.id() + "/questions", support.token(buyer), Map.of("body", "Question"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.code").value("LMS_REFUSED"))
			.andExpect(jsonPath("$.message").value("courses.errors.askLocked"));
		send("/api/v1/me/lms/items/" + paid.id() + "/questions", support.token(overdue), Map.of("body", "Question"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.askLocked"));
	}

	@Test
	void aLockedButEnrolledStudentReadsButDoesNotAsk() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft paid = LmsTestData.classItem(false);
		UUID course = support.course(master, support.draft(List.of(), paid));
		support.enrolmentDueDaysAgo(course, student, master, 30);
		String token = support.token(student);

		mockMvc.perform(get("/api/v1/me/lms/items/" + paid.id() + "/questions").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.questions.length()").value(0));
		send("/api/v1/me/lms/items/" + paid.id() + "/questions", token, Map.of("body", "Question"))
			.andExpect(status().isConflict());
	}

	@Test
	void aLockedStudentCannotAskOnAFreeClass() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentDueDaysAgo(course, student, master, 30);

		send("/api/v1/me/lms/items/" + free.id() + "/questions", support.token(student), Map.of("body", "Question"))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.askLocked"));
	}

	@Test
	void aStudentWithNoAccessCannotReadTheQuestionsOfAPaidClass() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID stranger = support.user("STUDENT");
		LmsItemDraft paid = LmsTestData.classItem(false);
		support.course(master, support.draft(List.of(), paid));

		mockMvc.perform(get("/api/v1/me/lms/items/" + paid.id() + "/questions").header("Authorization", "Bearer " + support.token(stranger)))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"))
			.andExpect(jsonPath("$.message").value("courses.errors.locked"));
	}

	@Test
	void emptyAndOverLongTextsAreRefusedAndTheLimitIsExact() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		String token = support.token(student);
		String path = "/api/v1/me/lms/items/" + free.id() + "/questions";

		send(path, token, Map.of("body", "   ")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionEmpty"));
		send(path, token, Map.of("body", "x".repeat(1001))).andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionLong"));
		send(path, token, Map.of("body", "x".repeat(1000))).andExpect(status().isNoContent());
	}

	@Test
	void tenQuestionsADayAndDeletingOneDoesNotFreeASlot() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		String token = support.token(student);
		String path = "/api/v1/me/lms/items/" + free.id() + "/questions";

		for (int i = 1; i <= 10; i++) {
			send(path, token, Map.of("body", "Question " + i)).andExpect(status().isNoContent());
		}
		send(path, token, Map.of("body", "Eleventh")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionLimit"));

		UUID first = jdbc.queryForObject("select id from lms_questions where student_id = ? and body = 'Question 1'", UUID.class, student);
		remove("/api/v1/me/lms/questions/" + first, token);
		send(path, token, Map.of("body", "Still refused")).andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionLimit"));
	}

	@Test
	void hiddenQuestionsShowOnlyToTheirAuthorUntilShownAgain() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID asker = support.user("STUDENT");
		UUID other = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		String askerToken = support.token(asker);
		String otherToken = support.token(other);
		send("/api/v1/me/lms/items/" + free.id() + "/questions", askerToken, Map.of("body", "Spam?")).andExpect(status().isNoContent());
		UUID question = jdbc.queryForObject("select id from lms_questions where body = 'Spam?' and student_id = ?", UUID.class, asker);
		String masterToken = support.token(master);

		send("/api/v1/staff/lms/questions/" + question + "/hide", masterToken, Map.of("hidden", true))
			.andExpect(status().isNoContent());
		listOf(free, otherToken, 0);
		listOf(free, askerToken, 1);
		assertThat(support.count("select count(*) from lms_questions where id = ? and hidden", question)).isEqualTo(1);

		send("/api/v1/staff/lms/questions/" + question + "/hide", masterToken, Map.of("hidden", false))
			.andExpect(status().isNoContent());
		listOf(free, otherToken, 1);
	}

	@Test
	void aStudentDeletesOnlyTheirOwnUnansweredQuestion() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID asker = support.user("STUDENT");
		UUID other = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		String askerToken = support.token(asker);
		String otherToken = support.token(other);
		send("/api/v1/me/lms/items/" + free.id() + "/questions", askerToken, Map.of("body", "Mine")).andExpect(status().isNoContent());
		send("/api/v1/me/lms/items/" + free.id() + "/questions", askerToken, Map.of("body", "Answered later"))
			.andExpect(status().isNoContent());
		UUID mine = jdbc.queryForObject("select id from lms_questions where body = 'Mine' and student_id = ?", UUID.class, asker);
		UUID answered = jdbc.queryForObject("select id from lms_questions where body = 'Answered later' and student_id = ?", UUID.class, asker);

		remove("/api/v1/me/lms/questions/" + mine, otherToken).andExpect(status().isNotFound());
		send("/api/v1/staff/lms/questions/" + answered + "/answers", masterToken(master), Map.of("body", "Yes"))
			.andExpect(status().isNoContent());
		remove("/api/v1/me/lms/questions/" + answered, askerToken).andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionAnswered"));
		remove("/api/v1/me/lms/questions/" + mine, askerToken).andExpect(status().isNoContent());

		listOf(free, askerToken, 1);
		assertThat(support.count("select count(*) from lms_questions where id = ? and deleted_at is not null", mine)).isEqualTo(1);
	}

	@Test
	void staffRoutesRefuseAStudentAndTheStudentRoutesRefuseStaff() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));

		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/questions").header("Authorization", "Bearer " + support.token(student)))
			.andExpect(status().isForbidden());
		mockMvc.perform(get("/api/v1/me/lms/items/" + free.id() + "/questions").header("Authorization", "Bearer " + masterToken(master)))
			.andExpect(status().isForbidden());
	}

	@Test
	void anonymousCallersAreUnauthorised() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));

		mockMvc.perform(get("/api/v1/me/lms/items/" + free.id() + "/questions")).andExpect(status().isUnauthorized());
	}

	private String masterToken(UUID master) throws Exception {
		return support.token(master);
	}

	private ResultActions send(String path, String token, Object body) throws Exception {
		return mockMvc.perform(post(path).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

	private ResultActions remove(String path, String token) throws Exception {
		return mockMvc.perform(delete(path).header("Authorization", "Bearer " + token));
	}

	/** The student's list for the item carries {@code count} questions. */
	private void listOf(LmsItemDraft item, String token, int count) throws Exception {
		mockMvc.perform(get("/api/v1/me/lms/items/" + item.id() + "/questions").header("Authorization", "Bearer " + token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.questions.length()").value(count));
	}

}
