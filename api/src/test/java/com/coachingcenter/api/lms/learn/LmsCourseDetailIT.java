package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsTestData;

import tools.jackson.databind.JsonNode;

/** The course page for each student state of the preview bar (plan section 6, section 10): visitor, signed in, paid, instalments, locked, ended. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsCourseDetailIT extends LearnTestSupport {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private LmsItemDraft freeClass;

	private LmsItemDraft paidClass;

	private LmsItemDraft paidExam;

	private LmsItemDraft soonClass;

	private UUID course;

	@Autowired
	private LearnCourseReader reader;

	@BeforeEach
	void setUp() {
		setUpUsers();
		freeClass = item(LmsItemKind.CLASS, true, null, "free-video", 30);
		paidClass = item(LmsItemKind.CLASS, false, null, "paid-video", 40);
		paidExam = item(LmsItemKind.EXAM, false, null, null, null);
		soonClass = item(LmsItemKind.CLASS, false, Instant.now().plus(5, ChronoUnit.DAYS), "soon-video", 20);
		course = publish(draft("Physics " + UUID.randomUUID(), BigDecimal.valueOf(3960), List.of(freeClass, paidClass, paidExam,
				soonClass)));
	}

	@Test
	void anInstructorsPhotoIsServedFromThePublicAddress() {
		UUID profile = UUID.randomUUID();
		new JdbcTemplate(dataSource).update(
				"insert into lms_instructors (id, name_en, name_bn, photo_stored_name) values (?, 'Teacher', 'শিক্ষক', 'face.jpg')",
				profile);

		assertThat(reader.instructor(profile).orElseThrow().photoUrl()).isEqualTo("/api/v1/public/lms/files/face.jpg");
	}

	@Test
	void aVisitorWithoutAnEnrolmentSeesBuyOnPaidItemsAndOpenOnFreeOnes() throws Exception {
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(detail.get("signedIn").asBoolean()).isTrue();
		assertThat(detail.get("enrolment").isNull()).isTrue();
		assertThat(detail.get("canReview").asBoolean()).isFalse();
		assertThat(detail.get("whatsappUrl").isNull()).isTrue();
		assertThat(detail.get("announcements")).isEmpty();
		assertThat(stateOf(detail, freeClass.id())).isEqualTo("OPEN");
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("BUY");
		assertThat(stateOf(detail, soonClass.id())).isEqualTo("SOON");
		assertThat(detail.get("options")).isEmpty();
		JsonNode routine = detail.get("routine");
		assertThat(routine).hasSize(1);
		assertThat(routine.get(0).get("itemId").asText()).isEqualTo(soonClass.id().toString());
	}

	@Test
	void aFullPaymentOpensThePaidItemsAndShowsThePaidTotal() throws Exception {
		UUID enrolment = enrol(3960, new LmsTestData.Part(BigDecimal.valueOf(3960), LocalDate.now(DHAKA).minusDays(5)));
		payment(enrolment, 3960);
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(detail.get("enrolment").get("status").asText()).isEqualTo("COMPLETED");
		assertThat(detail.get("enrolment").get("paid").decimalValue()).isEqualByComparingTo("3960");
		assertThat(detail.get("enrolment").get("due").decimalValue()).isEqualByComparingTo("0");
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("OPEN");
		assertThat(stateOf(detail, paidExam.id())).isEqualTo("OPEN");
		assertThat(detail.get("canReview").asBoolean()).isTrue();
	}

	@Test
	void anInstalmentPaidAndNotDueSoonLeavesTheItemsOpen() throws Exception {
		UUID enrolment = enrol(3960,
				new LmsTestData.Part(BigDecimal.valueOf(1980), LocalDate.now(DHAKA).minusDays(20)),
				new LmsTestData.Part(BigDecimal.valueOf(1980), LocalDate.now(DHAKA).plusDays(10)));
		payment(enrolment, 1980);
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		JsonNode enrolmentView = detail.get("enrolment");
		assertThat(enrolmentView.get("status").asText()).isEqualTo("ACTIVE");
		assertThat(enrolmentView.get("instalments").get(0).get("state").asText()).isEqualTo("PAID");
		assertThat(enrolmentView.get("nextDue").get("seq").asInt()).isEqualTo(2);
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("OPEN");
	}

	@Test
	void aPartDueInTwoDaysIsDueSoonAndStillOpen() throws Exception {
		UUID enrolment = enrol(3960,
				new LmsTestData.Part(BigDecimal.valueOf(1980), LocalDate.now(DHAKA).minusDays(20)),
				new LmsTestData.Part(BigDecimal.valueOf(1980), LocalDate.now(DHAKA).plusDays(2)));
		payment(enrolment, 1980);
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(detail.get("enrolment").get("status").asText()).isEqualTo("DUE_SOON");
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("OPEN");
	}

	@Test
	void aPartPastItsGraceDaysLocksThePaidItemsButNotTheFreeOnes() throws Exception {
		enrol(3960, new LmsTestData.Part(BigDecimal.valueOf(3960), LocalDate.now(DHAKA).minusDays(10)));
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(detail.get("enrolment").get("status").asText()).isEqualTo("LOCKED");
		assertThat(detail.get("enrolment").get("locksOn").isNull()).isFalse();
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("OVERDUE");
		assertThat(stateOf(detail, freeClass.id())).isEqualTo("OPEN");
	}

	@Test
	void anEnrolmentPastItsAccessEndIsEndedAndItsPaidItemsAreClosed() throws Exception {
		UUID enrolment = enrol(3960, new LmsTestData.Part(BigDecimal.valueOf(3960), LocalDate.now(DHAKA).minusDays(200)));
		payment(enrolment, 3960);
		jdbc.update("update lms_enrolments set access_ends_at = now() - interval '1 day' where id = ?", enrolment);
		JsonNode detail = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(detail.get("enrolment").get("status").asText()).isEqualTo("ENDED");
		assertThat(stateOf(detail, paidClass.id())).isEqualTo("ENDED");
	}

	@Test
	void announcementsWhatsAppAndReviewRightsAreTheEnrolledStudentsOnly() throws Exception {
		jdbc.update("""
				insert into lms_announcements (id, course_id, title_en, title_bn, body_en, body_bn, created_by)
				values (?, ?, 'Welcome', 'স্বাগতম', 'Body', 'বডি', ?)
				""", UUID.randomUUID(), course, admin);
		JsonNode before = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(before.get("announcements")).isEmpty();
		enrol(3960, new LmsTestData.Part(BigDecimal.valueOf(3960), LocalDate.now(DHAKA).plusDays(30)));
		JsonNode after = body(asStudent(get("/api/v1/lms/courses/" + course)));
		assertThat(after.get("announcements")).hasSize(1);
		assertThat(after.get("announcements").get(0).get("titleEn").asText()).isEqualTo("Welcome");
		assertThat(after.get("canReview").asBoolean()).isTrue();
	}

	@Test
	void aDraftIsNotFoundAndAnArchivedCourseIsNotFoundUnlessEnrolled() throws Exception {
		UUID draftCourse = saved(draft("Draft " + UUID.randomUUID(), BigDecimal.ZERO, List.of()), "DRAFT");
		asStudent(get("/api/v1/lms/courses/" + draftCourse)).andExpect(status().isNotFound());
		UUID archived = saved(draft("Archived " + UUID.randomUUID(), BigDecimal.valueOf(100), List.of(item(LmsItemKind.CLASS, false, null, "old", 10))), "ARCHIVED");
		asStudent(get("/api/v1/lms/courses/" + archived)).andExpect(status().isNotFound());
		enrol(archived, 100, new LmsTestData.Part(BigDecimal.valueOf(100), LocalDate.now(DHAKA).plusDays(30)));
		asStudent(get("/api/v1/lms/courses/" + archived)).andExpect(status().isOk());
	}

	@Test
	void theRoutineListsDatedItemsInTimeOrder() throws Exception {
		Instant later = Instant.now().plus(20, ChronoUnit.DAYS);
		Instant sooner = Instant.now().plus(3, ChronoUnit.DAYS);
		LmsItemDraft lateItem = item(LmsItemKind.CLASS, true, later, "late-video", 10);
		LmsItemDraft earlyItem = item(LmsItemKind.CLASS, true, sooner, "early-video", 10);
		UUID dated = publish(draft("Routine " + UUID.randomUUID(), BigDecimal.ZERO, List.of(lateItem, earlyItem)));
		JsonNode routine = body(asStudent(get("/api/v1/lms/courses/" + dated))).get("routine");
		assertThat(routine).hasSize(2);
		assertThat(routine.get(0).get("itemId").asText()).isEqualTo(earlyItem.id().toString());
		assertThat(routine.get(1).get("itemId").asText()).isEqualTo(lateItem.id().toString());
	}

	private static String stateOf(JsonNode detail, UUID itemId) {
		for (JsonNode section : detail.get("sections")) {
			for (JsonNode item : section.get("items")) {
				if (item.get("id").asText().equals(itemId.toString())) {
					return item.get("state").asText();
				}
			}
		}
		throw new AssertionError("No item " + itemId + " in the course page");
	}

	private UUID enrol(int total, LmsTestData.Part... parts) {
		return enrol(course, total, parts);
	}

	private UUID enrol(UUID courseId, int total, LmsTestData.Part... parts) {
		return LmsTestData.enrolment(jdbc, courseId, student, admin, BigDecimal.valueOf(total), List.of(parts));
	}

	private void payment(UUID enrolment, int amount) {
		LmsTestData.payment(jdbc, enrolment, BigDecimal.valueOf(amount), LocalDate.now(DHAKA), false, admin);
	}

}
