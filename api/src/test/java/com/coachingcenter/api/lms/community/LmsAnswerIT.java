package com.coachingcenter.api.lms.community;

import static org.assertj.core.api.Assertions.assertThat;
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
 * Staff Q&amp;A (plan D16): who may answer and hide (roles), an Instructor only on their own courses, the answer's author, and the
 * order of the staff list (unanswered first).
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsAnswerIT extends PostgresIntegrationTest {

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
	void theMasterAdminAnswersAndTheAnswerCarriesTheAuthorsRole() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		UUID question = ask(student, free, "How?");

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(master), Map.of("body", "Like this."))
			.andExpect(status().isNoContent());

		assertThat(support.count("select count(*) from lms_answers where question_id = ? and author_role = 'MASTER_ADMIN'", question))
			.isEqualTo(1);
		assertThat(support.count("select count(*) from student_notices where kind = 'COURSE_QA_ANSWERED' and message_key = ?",
				question.toString())).isEqualTo(1);
		mockMvc.perform(get("/api/v1/me/lms/items/" + free.id() + "/questions").header("Authorization", "Bearer " + support.token(student)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.questions[0].answers.length()").value(1))
			.andExpect(jsonPath("$.questions[0].answers[0].authorRole").value("MASTER_ADMIN"))
			.andExpect(jsonPath("$.questions[0].answers[0].body").value("Like this."));
	}

	@Test
	void aSystemAdminAnswersAndHides() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID system = support.user("SYSTEM_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		UUID question = ask(student, free, "Fees?");

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(system), Map.of("body", "See the notice."))
			.andExpect(status().isNoContent());
		send("/api/v1/staff/lms/questions/" + question + "/hide", support.token(system), Map.of("hidden", true))
			.andExpect(status().isNoContent());
		assertThat(support.count("select count(*) from lms_questions where id = ? and hidden", question)).isEqualTo(1);
	}

	@Test
	void anInstructorAnswersOnlyTheirOwnCourses() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID teacher = support.user("INSTRUCTOR");
		UUID otherTeacher = support.user("INSTRUCTOR");
		UUID student = support.user("STUDENT");
		UUID linked = support.instructor(teacher);
		support.instructor(otherTeacher);
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(linked), free));
		UUID question = ask(student, free, "Which book?");

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(teacher), Map.of("body", "Chapter 3."))
			.andExpect(status().isNoContent());
		assertThat(support.count("select count(*) from lms_answers where question_id = ? and author_role = 'INSTRUCTOR'", question))
			.isEqualTo(1);

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(otherTeacher), Map.of("body", "Mine too"))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/questions").header("Authorization", "Bearer " + support.token(teacher)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$[0].itemTitleEn").value("Class"));
		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/questions").header("Authorization", "Bearer " + support.token(otherTeacher)))
			.andExpect(status().isForbidden());
	}

	@Test
	void anInstructorCannotHideAQuestion() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID teacher = support.user("INSTRUCTOR");
		UUID student = support.user("STUDENT");
		support.instructor(teacher);
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID linked = jdbc.queryForObject("select id from lms_instructors where user_id = ?", UUID.class, teacher);
		support.course(master, support.draft(List.of(linked), free));
		UUID question = ask(student, free, "Hide me?");

		send("/api/v1/staff/lms/questions/" + question + "/hide", support.token(teacher), Map.of("hidden", true))
			.andExpect(status().isForbidden());
		assertThat(support.count("select count(*) from lms_questions where id = ? and hidden", question)).isZero();
	}

	@Test
	void theStaffListPutsUnansweredQuestionsFirst() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		UUID answered = ask(student, free, "Answered first");
		UUID open = ask(student, free, "Still open");
		send("/api/v1/staff/lms/questions/" + answered + "/answers", support.token(master), Map.of("body", "Done."))
			.andExpect(status().isNoContent());

		mockMvc.perform(get("/api/v1/staff/lms/courses/" + course + "/questions").header("Authorization", "Bearer " + support.token(master)))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.length()").value(2))
			.andExpect(jsonPath("$[0].id").value(open.toString()))
			.andExpect(jsonPath("$[1].id").value(answered.toString()));
	}

	@Test
	void answersAreRefusedForAnEmptyTextAndAnUnknownQuestion() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		UUID question = ask(student, free, "Empty?");

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(master), Map.of("body", "  "))
			.andExpect(status().isConflict())
			.andExpect(jsonPath("$.message").value("courses.errors.questionEmpty"));
		send("/api/v1/staff/lms/questions/" + UUID.randomUUID() + "/answers", support.token(master), Map.of("body", "x"))
			.andExpect(status().isNotFound());
	}

	@Test
	void aStudentCannotAnswerOrHide() throws Exception {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		support.course(master, support.draft(List.of(), free));
		UUID question = ask(student, free, "Mine");

		send("/api/v1/staff/lms/questions/" + question + "/answers", support.token(student), Map.of("body", "Me"))
			.andExpect(status().isForbidden());
		send("/api/v1/staff/lms/questions/" + question + "/hide", support.token(student), Map.of("hidden", true))
			.andExpect(status().isForbidden());
	}

	private UUID ask(UUID student, LmsItemDraft item, String body) throws Exception {
		send("/api/v1/me/lms/items/" + item.id() + "/questions", support.token(student), Map.of("body", body))
			.andExpect(status().isNoContent());
		return jdbc.queryForObject("select id from lms_questions where body = ? and student_id = ? order by created_at desc limit 1", UUID.class, body, student);
	}

	private ResultActions send(String path, String token, Object body) throws Exception {
		return mockMvc.perform(post(path).header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(body)));
	}

}
