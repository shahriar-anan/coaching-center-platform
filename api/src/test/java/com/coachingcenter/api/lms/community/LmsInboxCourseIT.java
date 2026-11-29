package com.coachingcenter.api.lms.community;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.exams.StudentInboxService;
import com.coachingcenter.api.exams.StudentInboxService.NoticeView;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * The student inbox's course block (contracts section 9.3): a course notice names its course, and its class for the kinds that
 * name one; an exam notice names no course. Each student's inbox is read on its own, so rows left by other tests do not matter.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsInboxCourseIT extends PostgresIntegrationTest {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private DataSource dataSource;

	@Autowired
	private PasswordEncoder passwords;

	@Autowired
	private ObjectMapper json;

	@Autowired
	private LmsNotices notices;

	@Autowired
	private StudentInboxService inbox;

	private JdbcTemplate jdbc;

	private CommunityTestSupport support;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		support = new CommunityTestSupport(jdbc, passwords, mockMvc, json);
	}

	@Test
	void aCourseNoticeNamesItsCourseAndNoClassWhenItNamesNone() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(true)));
		UUID enrolment = support.enrolmentActive(course, student, master);

		notices.enrolled(enrolment);

		NoticeView view = notice(student, "COURSE_ENROLLED");
		assertThat(view.course()).isNotNull();
		assertThat(view.course().id()).isEqualTo(course);
		assertThat(view.course().titleEn()).isEqualTo("Course");
		assertThat(view.course().titleBn()).isEqualTo("কোর্স");
		assertThat(view.course().itemId()).isNull();
		assertThat(view.exam()).isNull();
	}

	@Test
	void aNewClassNoticeNamesTheClass() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentActive(course, student, master);

		notices.newItems(course, List.of(free.id()));

		NoticeView view = notice(student, "COURSE_NEW_ITEM");
		assertThat(view.course().id()).isEqualTo(course);
		assertThat(view.course().itemId()).isEqualTo(free.id());
	}

	@Test
	void anExamNoticeHasNoCourseBlock() {
		UUID student = support.user("STUDENT");
		jdbc.update("insert into student_notices (id, user_id, kind, message_key, exam_id, participant_id, created_at)"
				+ " values (?, ?, 'EXAM_OPEN', ?, null, null, ?)", UUID.randomUUID(), student, UUID.randomUUID().toString(),
				Timestamp.from(Instant.parse("2026-11-01T04:00:00Z")));

		NoticeView view = notice(student, "EXAM_OPEN");
		assertThat(view.course()).isNull();
	}

	/** The one notice of this kind in the student's inbox. */
	private NoticeView notice(UUID student, String kind) {
		List<NoticeView> found = inbox.list(student, null, PageRequest.of(0, 50)).getContent().stream()
			.filter(view -> kind.equals(view.kind())).toList();
		assertThat(found).hasSize(1);
		return found.get(0);
	}

}
