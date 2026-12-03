package com.coachingcenter.api.lms.community;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import javax.sql.DataSource;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;

import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsNotices;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.ObjectMapper;

/**
 * The course notices and mail (contracts section 7): each event writes its kind once, linked to its course (and class), mail only for a
 * receipt, a reminder and a lock, to a verified address only, and the new-class job writes once a day per student and course.
 */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsNoticesIT extends PostgresIntegrationTest {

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
	private LmsNewItemsJob job;

	private JdbcTemplate jdbc;

	private CommunityTestSupport support;

	@BeforeEach
	void setUp() {
		jdbc = new JdbcTemplate(dataSource);
		support = new CommunityTestSupport(jdbc, passwords, mockMvc, json);
	}

	@Test
	void enrolmentAndPaymentNoticesAreWrittenOnceAndTheReceiptIsQueuedForAVerifiedAddress() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = verifiedStudent();
		LmsItemDraft free = LmsTestData.classItem(false);
		UUID course = support.course(master, support.draft(List.of(), free));
		UUID enrolment = support.enrolmentActive(course, student, master);

		notices.enrolled(enrolment);
		notices.enrolled(enrolment);
		assertThat(noticeCount("COURSE_ENROLLED", enrolment.toString())).isEqualTo(1);
		assertThat(jdbc.queryForObject("select lms_course_id from student_notices where kind = 'COURSE_ENROLLED' and message_key = ?",
				UUID.class, enrolment.toString())).isEqualTo(course);

		UUID payment = LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(500), LocalDate.now(CommunityTestSupport.DHAKA), false,
				master);
		notices.paymentReceived(payment);
		notices.paymentReceived(payment);
		assertThat(noticeCount("COURSE_PAYMENT_RECEIVED", payment.toString())).isEqualTo(1);
		assertThat(mailCount("COURSE_RECEIPT", payment.toString(), student)).isEqualTo(1);

		UUID voided = LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(100), LocalDate.now(CommunityTestSupport.DHAKA), false,
				master);
		jdbc.update("update lms_payments set voided_at = now() where id = ?", voided);
		notices.paymentReceived(voided);
		assertThat(noticeCount("COURSE_PAYMENT_RECEIVED", voided.toString())).isZero();
	}

	@Test
	void aReceiptIsNotMailedToAnAddressThatIsNotVerified() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		UUID enrolment = support.enrolmentActive(course, student, master);
		UUID payment = LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(500), LocalDate.now(CommunityTestSupport.DHAKA), false,
				master);

		notices.paymentReceived(payment);
		assertThat(noticeCount("COURSE_PAYMENT_RECEIVED", payment.toString())).isEqualTo(1);
		assertThat(support.count("select count(*) from exam_outbound_mail where kind = 'COURSE_RECEIPT' and message_key = ?",
				payment.toString())).isZero();
	}

	@Test
	void anInstalmentNoticeAndItsMailAreWrittenOnlyWhileTheAmountIsUncovered() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = verifiedStudent();
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		LocalDate soon = LocalDate.now(CommunityTestSupport.DHAKA).plusDays(2);
		UUID enrolment = LmsTestData.enrolment(jdbc, course, student, master, BigDecimal.valueOf(1000),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(1000), soon)));
		String key = enrolment + ":1:" + soon;

		notices.instalmentDueSoon(enrolment, 1);
		notices.instalmentDueSoon(enrolment, 1);
		assertThat(noticeCount("COURSE_INSTALMENT_DUE_SOON", key)).isEqualTo(1);
		assertThat(mailCount("COURSE_INSTALMENT_DUE_SOON", key, student)).isEqualTo(1);

		notices.instalmentDueToday(enrolment, 1);
		assertThat(noticeCount("COURSE_INSTALMENT_DUE_TODAY", key)).isEqualTo(1);

		UUID paidStudent = verifiedStudent();
		UUID paidEnrolment = LmsTestData.enrolment(jdbc, course, paidStudent, master, BigDecimal.valueOf(1000),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(1000), soon)));
		LmsTestData.payment(jdbc, paidEnrolment, BigDecimal.valueOf(1000), LocalDate.now(CommunityTestSupport.DHAKA), false, master);
		notices.instalmentDueSoon(paidEnrolment, 1);
		assertThat(noticeCount("COURSE_INSTALMENT_DUE_SOON", paidEnrolment + ":1:" + soon)).isZero();
	}

	@Test
	void anOverdueInstalmentIsWrittenOnceWithItsMail() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = verifiedStudent();
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		LocalDate past = LocalDate.now(CommunityTestSupport.DHAKA).minusDays(10);
		UUID enrolment = LmsTestData.enrolment(jdbc, course, student, master, BigDecimal.valueOf(1000),
				List.of(new LmsTestData.Part(BigDecimal.valueOf(1000), past)));
		String key = enrolment + ":1:" + past;

		notices.instalmentOverdue(enrolment, 1);
		notices.instalmentOverdue(enrolment, 1);
		assertThat(noticeCount("COURSE_INSTALMENT_OVERDUE", key)).isEqualTo(1);
		assertThat(mailCount("COURSE_INSTALMENT_OVERDUE", key, student)).isEqualTo(1);
	}

	@Test
	void aLockMailsTheStudentOnceAndTheUnlockOnlyNotifies() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = verifiedStudent();
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		UUID enrolment = support.enrolmentDueDaysAgo(course, student, master, 30);
		String key = enrolment + ":" + LocalDate.now(CommunityTestSupport.DHAKA);

		notices.locked(enrolment);
		notices.locked(enrolment);
		assertThat(noticeCount("COURSE_LOCKED", key)).isEqualTo(1);
		assertThat(mailCount("COURSE_LOCKED", key, student)).isEqualTo(1);

		notices.unlocked(enrolment);
		assertThat(noticeCount("COURSE_UNLOCKED", key)).isEqualTo(1);
		assertThat(support.count("select count(*) from exam_outbound_mail where user_id = ?", student)).isEqualTo(1);
	}

	@Test
	void anAccessEndingNoticeIsWrittenOnceAndNothingForARevokedEnrolment() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		UUID enrolment = support.enrolmentActive(course, student, master);
		UUID revoked = support.enrolmentActive(course, support.user("STUDENT"), master);
		jdbc.update("update lms_enrolments set revoked_at = now() where id = ?", revoked);

		notices.accessEnding(enrolment);
		notices.accessEnding(enrolment);
		notices.accessEnding(revoked);
		assertThat(noticeCount("COURSE_ACCESS_ENDING", enrolment.toString())).isEqualTo(1);
		assertThat(noticeCount("COURSE_ACCESS_ENDING", revoked.toString())).isZero();
	}

	@Test
	void newClassesGoToEveryLiveStudentOncePerDay() {
		UUID master = support.user("MASTER_ADMIN");
		UUID first = support.user("STUDENT");
		UUID second = support.user("STUDENT");
		UUID gone = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentActive(course, first, master);
		support.enrolmentActive(course, second, master);
		UUID revoked = support.enrolmentActive(course, gone, master);
		jdbc.update("update lms_enrolments set revoked_at = now() where id = ?", revoked);

		notices.newItems(course, List.of(free.id()));
		notices.newItems(course, List.of(free.id()));
		assertThat(support.count("select count(*) from student_notices where kind = 'COURSE_NEW_ITEM' and lms_course_id = ?", course))
			.isEqualTo(2);
		assertThat(jdbc.queryForObject("select lms_item_id from student_notices where kind = 'COURSE_NEW_ITEM' and lms_course_id = ? limit 1",
				UUID.class, course)).isEqualTo(free.id());
	}

	@Test
	void aQuestionTellsTheAdminsAndTheLinkedInstructorsButNotTheOtherInstructorsOrTheStudent() {
		UUID master = support.user("MASTER_ADMIN");
		UUID system = support.user("SYSTEM_ADMIN");
		UUID teacher = support.user("INSTRUCTOR");
		UUID outsider = support.user("INSTRUCTOR");
		UUID student = support.user("STUDENT");
		UUID linked = support.instructor(teacher);
		support.instructor(outsider);
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(linked), free));
		UUID question = UUID.randomUUID();
		jdbc.update("insert into lms_questions (id, course_id, item_id, student_id, body) values (?, ?, ?, ?, 'Why?')", question, course,
				free.id(), student);

		notices.questionAsked(question);
		notices.questionAsked(question);
		assertThat(staffCount("COURSE_QUESTION", master, question)).isEqualTo(1);
		assertThat(staffCount("COURSE_QUESTION", system, question)).isEqualTo(1);
		assertThat(staffCount("COURSE_QUESTION", teacher, question)).isEqualTo(1);
		assertThat(staffCount("COURSE_QUESTION", outsider, question)).isZero();
		assertThat(support.count("select count(*) from student_notices where user_id = ?", student)).isZero();
	}

	@Test
	void anAnswerTellsTheStudentOnceAndAnAnnouncementTellsEveryLiveStudent() {
		UUID master = support.user("MASTER_ADMIN");
		UUID asker = support.user("STUDENT");
		UUID other = support.user("STUDENT");
		UUID gone = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentActive(course, other, master);
		UUID revoked = support.enrolmentActive(course, gone, master);
		jdbc.update("update lms_enrolments set revoked_at = now() where id = ?", revoked);
		UUID question = UUID.randomUUID();
		jdbc.update("insert into lms_questions (id, course_id, item_id, student_id, body) values (?, ?, ?, ?, 'Q')", question, course,
				free.id(), asker);

		notices.questionAnswered(question);
		notices.questionAnswered(question);
		assertThat(noticeCount("COURSE_QA_ANSWERED", question.toString())).isEqualTo(1);

		UUID announcement = UUID.randomUUID();
		jdbc.update("""
				insert into lms_announcements (id, course_id, title_en, title_bn, body_en, body_bn, created_by)
				values (?, ?, 'Hi', 'হ্যালো', 'Body', 'শরীর', ?)
				""", announcement, course, master);
		notices.announcement(announcement);
		notices.announcement(announcement);
		assertThat(support.count("select count(*) from student_notices where kind = 'COURSE_ANNOUNCEMENT' and message_key like ?",
				announcement + ":%")).isEqualTo(1);
	}

	@Test
	void theMasterAdminIsToldOfWaitingChangesAndOfAPaymentToReview() {
		UUID master = support.user("MASTER_ADMIN");
		UUID system = support.user("SYSTEM_ADMIN");
		UUID student = support.user("STUDENT");
		UUID course = support.course(master, support.draft(List.of(), LmsTestData.classItem(false)));
		jdbc.update("update lms_courses set staged_at = now() where id = ?", course);

		notices.courseChangesWaiting(course);
		notices.courseChangesWaiting(course);
		assertThat(staffCount("COURSE_CHANGES_WAITING", master, course)).isEqualTo(1);
		assertThat(support.count("select count(*) from staff_notifications where kind = 'COURSE_CHANGES_WAITING' and recipient_id = ?",
				system)).isZero();

		UUID enrolment = support.enrolmentActive(course, student, master);
		UUID payment = LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(500), LocalDate.now(CommunityTestSupport.DHAKA), false,
				system);
		notices.paymentToReview(payment);
		assertThat(staffCount("COURSE_PAYMENT_TO_REVIEW", master, payment)).isEqualTo(1);
	}

	@Test
	void theNewClassJobWritesTheNoticesForItsWindowAndNothingOnTheNextRunForTheSameClasses() {
		UUID master = support.user("MASTER_ADMIN");
		UUID student = support.user("STUDENT");
		LmsItemDraft free = LmsTestData.classItem(true);
		UUID course = support.course(master, support.draft(List.of(), free));
		support.enrolmentActive(course, student, master);
		// The item's live time is the database clock and the job's window ends at the Java clock. On this machine the two differ by a few
		// milliseconds, so an item made a moment ago could be 'later than now' and be missed (seen 4 Dec: 2.7 ms). Back-date it.
		jdbc.update("update lms_items set first_live_at = now() - interval '1 minute' where course_id = ?", course);
		jdbc.update("delete from lms_job_runs where job = 'NEW_ITEMS'");
		jdbc.update("insert into lms_job_runs (job, ran_at) values ('NEW_ITEMS', now() - interval '2 hours')");

		job.run();
		assertThat(noticeCount("COURSE_NEW_ITEM", course + ":" + student + ":" + LocalDate.now(CommunityTestSupport.DHAKA)))
			.isEqualTo(1);
		job.run();
		assertThat(support.count("select count(*) from student_notices where kind = 'COURSE_NEW_ITEM' and lms_course_id = ? and user_id = ?",
				course, student)).isEqualTo(1);
	}

	private UUID verifiedStudent() {
		UUID student = support.user("STUDENT");
		jdbc.update("update users set email_verified_at = now() where id = ?", student);
		return student;
	}

	private int noticeCount(String kind, String key) {
		return support.count("select count(*) from student_notices where kind = ? and message_key = ?", kind, key);
	}

	private int mailCount(String kind, String key, UUID student) {
		return support.count("select count(*) from exam_outbound_mail where kind = ? and message_key = ? and user_id = ?", kind, key,
				student);
	}

	private int staffCount(String kind, UUID recipient, Object subject) {
		return support.count("select count(*) from staff_notifications where kind = ? and recipient_id = ? and dedupe_key like ?", kind,
				recipient, "%" + subject + "%");
	}

}
