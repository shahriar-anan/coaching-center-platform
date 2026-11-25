package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsPdfRef;

import tools.jackson.databind.JsonNode;

/** The learn page of an item: open items give their notes and files, locked and dated ones do not; neighbours; staff are refused. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsItemIT extends LearnTestSupport {

	private LmsItemDraft freeClass;

	private LmsItemDraft paidClass;

	private LmsItemDraft paidExam;

	private LmsItemDraft soonClass;

	private UUID course;

	@BeforeEach
	void setUp() {
		setUpUsers();
		freeClass = item(LmsItemKind.CLASS, true, null, "free-video", 30);
		paidClass = new LmsItemDraft(UUID.randomUUID(), LmsItemKind.CLASS, "Paid class", "পেইড ক্লাস", false, null, "YOUTUBE",
				"paid-video", null, 40, true, "Teacher notes", "শিক্ষকের নোট",
				null, new LmsPdfRef("Lesson.pdf", 1000, true, "lesson-stored.pdf"),
				List.of(new LmsPdfRef("Worksheet.pdf", 500, false, "worksheet-stored.pdf")));
		paidExam = item(LmsItemKind.EXAM, false, null, null, null);
		soonClass = item(LmsItemKind.CLASS, false, Instant.now().plus(5, ChronoUnit.DAYS), "soon-video", 20);
		course = publish(draft("Items " + UUID.randomUUID(), BigDecimal.valueOf(3960), List.of(freeClass, paidClass, paidExam,
				soonClass)));
	}

	@Test
	void anOpenItemGivesItsNotesAttachmentsAndNeighbours() throws Exception {
		LearnTestData.paidInFull(jdbc, course, student, admin, 3960);
		JsonNode page = body(asStudent(get("/api/v1/me/lms/items/" + paidClass.id())));
		assertThat(page.get("item").get("state").asText()).isEqualTo("OPEN");
		assertThat(page.get("notesEn").asText()).isEqualTo("Teacher notes");
		assertThat(page.get("attachments")).hasSize(1);
		assertThat(page.get("attachments").get(0).get("name").asText()).isEqualTo("Worksheet.pdf");
		assertThat(page.get("attachments").get(0).get("index").asInt()).isEqualTo(0);
		assertThat(page.get("previousId").asText()).isEqualTo(freeClass.id().toString());
		assertThat(page.get("nextId").asText()).isEqualTo(paidExam.id().toString());
		assertThat(page.get("canAsk").asBoolean()).isTrue();
		assertThat(page.get("courseId").asText()).isEqualTo(course.toString());
	}

	@Test
	void aLockedItemHidesItsNotesFilesAndQuestions() throws Exception {
		LearnTestData.locked(jdbc, course, student, admin, 3960);
		JsonNode page = body(asStudent(get("/api/v1/me/lms/items/" + paidClass.id())));
		assertThat(page.get("item").get("state").asText()).isEqualTo("OVERDUE");
		assertThat(page.get("notesEn").asText()).isEmpty();
		assertThat(page.get("attachments")).isEmpty();
		assertThat(page.get("canAsk").asBoolean()).isFalse();
		assertThat(page.get("item").get("pdf").get("name").asText()).isEqualTo("Lesson.pdf");
	}

	@Test
	void aFreeItemIsOpenForAStudentWithNoEnrolment() throws Exception {
		JsonNode page = body(asStudent(get("/api/v1/me/lms/items/" + freeClass.id())));
		assertThat(page.get("item").get("state").asText()).isEqualTo("OPEN");
		assertThat(page.get("notesEn").asText()).isEqualTo("Notes for the item");
		assertThat(page.get("canAsk").asBoolean()).isTrue();
	}

	@Test
	void aDatedItemIsNotOpenYet() throws Exception {
		JsonNode page = body(asStudent(get("/api/v1/me/lms/items/" + soonClass.id())));
		assertThat(page.get("item").get("state").asText()).isEqualTo("SOON");
		assertThat(page.get("canAsk").asBoolean()).isFalse();
		assertThat(page.get("notesEn").asText()).isEmpty();
	}

	@Test
	void openingAnItemRecordsWhenItWasOpened() throws Exception {
		asStudent(get("/api/v1/me/lms/items/" + freeClass.id())).andExpect(status().isOk());
		Integer opened = jdbc.queryForObject("""
				select count(*) from lms_progress where student_id = ? and item_id = ? and last_opened_at is not null
				""", Integer.class, student, freeClass.id());
		assertThat(opened).isEqualTo(1);
	}

	@Test
	void aStaffTokenIsRefused() throws Exception {
		String staff = tokenOf(admin, Role.MASTER_ADMIN);
		asToken(get("/api/v1/me/lms/items/" + freeClass.id()), staff).andExpect(status().isForbidden());
	}

	@Test
	void anUnknownItemIsNotFound() throws Exception {
		asStudent(get("/api/v1/me/lms/items/" + UUID.randomUUID())).andExpect(status().isNotFound());
	}

}
