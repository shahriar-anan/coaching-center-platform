package com.coachingcenter.api.lms.money;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.MutableClock;
import com.coachingcenter.api.PostgresIntegrationTest;
import com.coachingcenter.api.exams.LiveExamCourseGrants;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsTestData;

/**
 * The course's exam grants (plan section 6, rule 5): granted at enrolment, skipped when the student holds the exam, revoked by a lock or
 * an end and only those, restored when the enrolment opens again with its old start, kept when the item is removed, and given once for a
 * free-in-course exam. Against real PostgreSQL, rolled back after each test.
 */
@SpringBootTest
@Transactional
@Import(LmsExamGrantIT.ClockConfig.class)
class LmsExamGrantIT extends PostgresIntegrationTest {

	private static final Instant NOW = Instant.parse("2026-11-20T06:00:00Z");

	private static final LocalDate DUE = LocalDate.of(2026, 12, 20);

	private static final BigDecimal PRICE = new BigDecimal("5400");

	@Autowired
	private LmsExamGrants grants;

	@Autowired
	private LiveExamCourseGrants courseGrants;

	@Autowired
	private com.coachingcenter.api.exams.StudentLiveExamAccessService staffAccess;

	@Autowired
	private com.coachingcenter.api.lms.learn.LearnExamRefs examRefs;

	@Autowired
	private LmsDrafts drafts;

	@Autowired
	private MutableClock clock;

	@Autowired
	private JdbcTemplate jdbc;

	private UUID creator;

	private UUID student;

	private UUID category;

	private UUID course;

	private UUID enrolment;

	private UUID exam;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		creator = LmsTestData.user(jdbc, "MASTER_ADMIN");
		student = LmsTestData.user(jdbc, "STUDENT");
		category = LmsTestData.category(jdbc, "Law", "আইন");
		exam = insertExam();
		course = LmsTestData.course(jdbc, creator,
				LmsTestData.draft("Evidence", PRICE, 3, category, List.of(examItem(exam, false, "EXAM"))), "PUBLISHED");
		enrolment = LmsTestData.enrolment(jdbc, course, student, creator, PRICE,
				List.of(new LmsTestData.Part(PRICE, DUE)));
	}

	@Test
	void theEnrolmentGivesThePaidExamAGrantThatEndsWithTheEnrolment() {
		grants.grantForEnrolment(enrolment);

		assertThat(courseGrantCount(exam)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select access_ends_at is null from live_exam_grants where lms_enrolment_id = ?",
				Boolean.class, enrolment)).isTrue();
		assertThat(courseGrants.holdsExam(student, exam, NOW)).isTrue();
	}

	@Test
	void theGrantEndsOnTheEnrolmentsEnd() {
		Instant end = Instant.parse("2027-06-30T18:00:00Z");
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?", Timestamp.from(end), enrolment);

		grants.grantForEnrolment(enrolment);

		assertThat(jdbc.queryForObject("select access_ends_at from live_exam_grants where lms_enrolment_id = ?", Timestamp.class,
				enrolment).toInstant()).isEqualTo(end);
	}

	@Test
	void aStudentWhoHoldsTheExamAlreadyGetsNothingAndTheirGrantIsNotTouched() {
		UUID order = insertGrant(student, "ORDER", exam);

		grants.grantForEnrolment(enrolment);
		grants.sync(enrolment);

		assertThat(courseGrantCount(exam)).isZero();
		assertThat(revokedAt(order)).isNull();
	}

	@Test
	void aLockRevokesTheCourseGrantOnlyAndTheReasonSaysWhy() {
		UUID other = insertExam();
		UUID otherGrant = insertGrant(student, "ORDER", other);
		grants.grantForEnrolment(enrolment);

		clock.set(Instant.parse("2027-01-25T06:00:00Z"));
		grants.sync(enrolment);

		assertThat(courseGrantReason(exam)).isEqualTo(LiveExamCourseGrants.REASON_LOCKED);
		assertThat(courseGrants.holdsExam(student, exam, clock.instant())).isFalse();
		assertThat(revokedAt(otherGrant)).isNull();
		assertThat(courseGrants.holdsExam(student, other, clock.instant())).isTrue();
	}

	@Test
	void anOpenAgainEnrolmentRestoresTheGrantWithItsOldStart() {
		grants.grantForEnrolment(enrolment);
		Timestamp start = jdbc.queryForObject("select created_at from live_exam_grants where lms_enrolment_id = ?", Timestamp.class,
				enrolment);
		clock.set(Instant.parse("2027-01-25T06:00:00Z"));
		grants.sync(enrolment);

		LmsTestData.payment(jdbc, enrolment, PRICE, LocalDate.of(2027, 1, 25), false, null);
		grants.sync(enrolment);

		assertThat(courseGrantCount(exam)).isEqualTo(2);
		assertThat(jdbc.queryForObject("""
				select created_at from live_exam_grants
				where lms_enrolment_id = ? and revoked_at is null
				""", Timestamp.class, enrolment)).isEqualTo(start);
		assertThat(courseGrants.holdsExam(student, exam, clock.instant())).isTrue();
	}

	@Test
	void anEndedEnrolmentRevokesWithTheEndedReason() {
		grants.grantForEnrolment(enrolment);
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?",
				Timestamp.from(Instant.parse("2026-11-19T00:00:00Z")), enrolment);

		grants.sync(enrolment);

		assertThat(courseGrantReason(exam)).isEqualTo(LiveExamCourseGrants.REASON_ENDED);
	}

	@Test
	void removingAnExamFromTheCourseKeepsTheGrantsItGave() {
		grants.grantForEnrolment(enrolment);
		drafts.writeLive(course, LmsTestData.draft("Evidence", PRICE, 3, category, List.of()));

		grants.sync(enrolment);

		assertThat(revokedAt(courseGrantId(exam))).isNull();
		assertThat(courseGrants.holdsExam(student, exam, NOW)).isTrue();
	}

	@Test
	void aFreeInCourseExamGivesOneGrantWithNoEndWhenAStudentOpensIt() {
		UUID free = insertExam();
		drafts.writeLive(course, LmsTestData.draft("Evidence", PRICE, 3, category,
				List.of(examItem(free, true, "EXAM"))));
		UUID item = drafts.liveItems(course).get(0).id();

		grants.ensureFreeGrant(student, item);
		grants.ensureFreeGrant(student, item);

		assertThat(jdbc.queryForObject("select count(*) from live_exam_grants where student_id = ? and exam_id = ?", Integer.class,
				student, free)).isEqualTo(1);
		assertThat(jdbc.queryForObject("select lms_enrolment_id from live_exam_grants where exam_id = ?", UUID.class, free)).isNull();
		assertThat(courseGrants.holdsExam(student, free, NOW)).isTrue();
	}

	@Test
	void aPaidPackageItemGivesTheStudentTheWholePackage() {
		UUID module = newPackage(newCategory());
		drafts.writeLive(course, LmsTestData.draft("Evidence", PRICE, 3, category, List.of(packageItem(module))));

		grants.grantForEnrolment(enrolment);

		assertThat(jdbc.queryForObject("select count(*) from live_exam_grants where lms_enrolment_id = ? and module_id = ?",
				Integer.class, enrolment, module)).isEqualTo(1);
		assertThat(courseGrants.holdsPackage(student, module, NOW)).isTrue();
	}

	@Test
	void anExamAddedToTheCourseAfterEnrolmentIsGrantedOnTheNextSync() {
		grants.grantForEnrolment(enrolment);
		UUID added = insertExam();
		drafts.writeLive(course, LmsTestData.draft("Evidence", PRICE, 3, category,
				List.of(examItem(exam, false, "EXAM"), examItem(added, false, "EXAM"))));

		grants.sync(enrolment);

		assertThat(courseGrantCount(added)).isEqualTo(1);
		assertThat(courseGrants.holdsExam(student, added, NOW)).isTrue();
	}

	@Test
	void anExtensionMovesTheEndOfTheCourseGrants() {
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?", Timestamp.from(Instant.parse("2026-12-31T18:00:00Z")),
				enrolment);
		grants.grantForEnrolment(enrolment);
		Instant later = Instant.parse("2027-06-30T18:00:00Z");
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?", Timestamp.from(later), enrolment);

		grants.sync(enrolment);

		assertThat(jdbc.queryForObject("select access_ends_at from live_exam_grants where lms_enrolment_id = ? and revoked_at is null",
				Timestamp.class, enrolment).toInstant()).isEqualTo(later);
	}

	@Test
	void anExtensionAfterTheEndGivesTheExamBack() {
		grants.grantForEnrolment(enrolment);
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?",
				Timestamp.from(Instant.parse("2026-11-19T00:00:00Z")), enrolment);
		grants.sync(enrolment);
		assertThat(courseGrants.holdsExam(student, exam, NOW)).isFalse();

		Instant later = Instant.parse("2027-06-30T18:00:00Z");
		jdbc.update("update lms_enrolments set access_ends_at = ? where id = ?", Timestamp.from(later), enrolment);
		grants.sync(enrolment);

		assertThat(courseGrants.holdsExam(student, exam, NOW)).isTrue();
		assertThat(jdbc.queryForObject("select access_ends_at from live_exam_grants where lms_enrolment_id = ? and revoked_at is null",
				Timestamp.class, enrolment).toInstant()).isEqualTo(later);
	}

	@Test
	void aGrantAnAdminTookAwayIsNotGivenBackByTheNextSync() {
		grants.grantForEnrolment(enrolment);
		jdbc.update("update live_exam_grants set revoked_at = now(), revoke_reason = 'Taken back by hand' where lms_enrolment_id = ?",
				enrolment);

		grants.sync(enrolment);

		assertThat(courseGrantCount(exam)).isEqualTo(1);
		assertThat(courseGrants.holdsExam(student, exam, NOW)).isFalse();
	}

	@Test
	void theStaffStudentPageListsTheCoursesGrants() {
		grants.grantForEnrolment(enrolment);

		assertThat(staffAccess.list(student, org.springframework.data.domain.PageRequest.of(0, 20)).getContent())
			.anySatisfy(row -> assertThat(row.via()).isEqualTo("COURSE"));
	}

	@Test
	void aPackageReferenceCountsTheExamsThatBelongToIt() {
		UUID module = newPackage(newCategory());
		UUID member = insertExam();
		jdbc.update("insert into live_exam_package_exams (id, module_id, exam_id, position, added_at) values (?, ?, ?, 1, now())",
				UUID.randomUUID(), module, member);

		assertThat(examRefs.refresh(new LmsExamRef(module, "PACKAGE", "Package", "Package", "PACKAGE", null, null, null)).examCount())
			.isEqualTo(1);
	}

	private int courseGrantCount(UUID examId) {
		return jdbc.queryForObject("select count(*) from live_exam_grants where lms_enrolment_id = ? and exam_id = ?", Integer.class,
				enrolment, examId);
	}

	private UUID courseGrantId(UUID examId) {
		return jdbc.queryForObject("select id from live_exam_grants where lms_enrolment_id = ? and exam_id = ?", UUID.class,
				enrolment, examId);
	}

	private String courseGrantReason(UUID examId) {
		return jdbc.queryForObject("select revoke_reason from live_exam_grants where lms_enrolment_id = ? and exam_id = ?",
				String.class, enrolment, examId);
	}

	private Timestamp revokedAt(UUID grantId) {
		return jdbc.queryForObject("select revoked_at from live_exam_grants where id = ?", Timestamp.class, grantId);
	}

	private UUID insertGrant(UUID studentId, String source, UUID examId) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into live_exam_grants (id, student_id, scope, exam_id, source, created_at) values (?, ?, 'EXAM', ?, ?, now())",
				id, studentId, examId, source);
		return id;
	}

	private static LmsItemDraft examItem(UUID examId, boolean free, String scope) {
		return new LmsItemDraft(UUID.randomUUID(), LmsItemKind.EXAM, "Exam", "Exam", free, null, null, null, null, null, true, "", "",
				new LmsExamRef(examId, scope, "Paper", "Paper", "MCQ", null, null, null), null, List.of());
	}

	private static LmsItemDraft packageItem(UUID moduleId) {
		return new LmsItemDraft(UUID.randomUUID(), LmsItemKind.EXAM, "Package", "Package", false, null, null, null, null, null, true,
				"", "", new LmsExamRef(moduleId, "PACKAGE", "Package", "Package", "PACKAGE", null, null, null), null, List.of());
	}

	/** A published exam in a published package, priced, with no access days (so its grants have no window of their own). */
	private UUID insertExam() {
		UUID examCategory = newCategory();
		UUID module = newPackage(examCategory);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				insert into live_exams (id, module_id, category_id, exam_type, title_en, title_bn, description_en, description_bn,
				    rules_en, rules_bn, paper_language, live_at, ends_at, duration_minutes, mode, status, finally_saved, pass_percent,
				    answers_changeable, price, is_free, discount_percent, discount_ends_at, access_days, published_at, created_at,
				    updated_at)
				values (?, null, ?, 'MCQ', 'Paper', 'Paper', '', '', '', '', 'BN', ?, ?, 30, 'LIVE', 'PUBLISHED', true, 50, true,
				    1000, false, null, null, null, ?, now(), now())
				""", id, examCategory, Timestamp.from(NOW.minusSeconds(3600)), Timestamp.from(NOW.plusSeconds(3600)),
				Timestamp.from(NOW.minusSeconds(3600)));
		jdbc.update("insert into live_exam_package_exams (id, module_id, exam_id, position, added_at, removed_at)"
				+ " values (?, ?, ?, 0, ?, null)", UUID.randomUUID(), module, id, Timestamp.from(NOW.minusSeconds(3600)));
		return id;
	}

	private UUID newCategory() {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into live_exam_categories (id, title_en, title_bn, position, created_at, updated_at)"
				+ " values (?, 'Category', 'Category', 0, now(), now())", id);
		return id;
	}

	/** A published package in the category, with no member yet. */
	private UUID newPackage(UUID examCategory) {
		UUID module = UUID.randomUUID();
		jdbc.update("""
				insert into live_exam_modules (id, category_id, title_en, title_bn, description_en, description_bn, access_mode,
				    status, finally_saved, position, created_at, updated_at)
				values (?, ?, 'Package', 'Package', '', '', 'MANUAL', 'PUBLISHED', true, 0, now(), now())
				""", module, examCategory);
		return module;
	}

	@TestConfiguration
	static class ClockConfig {

		@Bean
		@Primary
		MutableClock mutableClock() {
			return new MutableClock(NOW);
		}

	}

}
