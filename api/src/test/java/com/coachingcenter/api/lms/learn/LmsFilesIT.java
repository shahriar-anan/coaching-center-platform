package com.coachingcenter.api.lms.learn;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;

import com.coachingcenter.api.auth.CapturingEmailConfig;
import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsPdfRef;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsTestData;

/** The PDFs of a course: an item's file and its attachments only when open, and the routine of a course that has one. */
@SpringBootTest(properties = "app.courses.enabled=true")
@AutoConfigureMockMvc
@Import(CapturingEmailConfig.class)
class LmsFilesIT extends LearnTestSupport {

	private static final byte[] PDF_BYTES = "%PDF-1.4 course file".getBytes(StandardCharsets.US_ASCII);

	@Autowired
	private LocalFileStorage storage;

	private String lessonFile;

	private String missingFile;

	private LmsItemDraft lesson;

	private UUID course;

	@BeforeEach
	void setUp() throws Exception {
		setUpUsers();
		lessonFile = "lms-lesson-" + UUID.randomUUID() + ".pdf";
		missingFile = "lms-missing-" + UUID.randomUUID() + ".pdf";
		Path path = storage.resolve(lessonFile);
		Files.write(path, PDF_BYTES);
		lesson = new LmsItemDraft(UUID.randomUUID(), LmsItemKind.MATERIAL, "Lesson", "পাঠ", false, null, "YOUTUBE", null, null, null,
				true, "", "", null, new LmsPdfRef("Lesson.pdf", PDF_BYTES.length, true, lessonFile),
				List.of(new LmsPdfRef("Missing.pdf", 10, false, missingFile)));
		LmsItemDraft soon = item(LmsItemKind.CLASS, false, Instant.now().plus(3, ChronoUnit.DAYS), "soon", 5);
		course = publish(draft("Files " + UUID.randomUUID(), BigDecimal.valueOf(300), List.of(lesson, soon)));
		LearnTestData.paidInFull(jdbc, course, student, admin, 300);
	}

	@Test
	void anOpenItemsPdfIsServedInline() throws Exception {
		asStudent(get("/api/v1/me/lms/items/" + lesson.id() + "/file"))
			.andExpect(status().isOk())
			.andExpect(header().string("Content-Type", "application/pdf"))
			.andExpect(header().string("Content-Disposition", "inline"))
			.andExpect(header().string("Cache-Control", "no-store"));
		byte[] served = asStudent(get("/api/v1/me/lms/items/" + lesson.id() + "/file")).andReturn().getResponse().getContentAsByteArray();
		assertThat(served).isEqualTo(PDF_BYTES);
	}

	@Test
	void anAttachmentWithoutAFileOnDiskIsNotFound() throws Exception {
		asStudent(get("/api/v1/me/lms/items/" + lesson.id() + "/file").param("attachment", "0")).andExpect(status().isNotFound());
	}

	@Test
	void anAttachmentIndexOutOfRangeIsNotFound() throws Exception {
		asStudent(get("/api/v1/me/lms/items/" + lesson.id() + "/file").param("attachment", "5")).andExpect(status().isNotFound());
	}

	@Test
	void aLockedItemsFileIsRefused() throws Exception {
		UUID other = LmsTestData.user(jdbc, "STUDENT");
		LearnTestData.locked(jdbc, course, other, admin, 300);
		asToken(get("/api/v1/me/lms/items/" + lesson.id() + "/file"), tokenOf(other, Role.STUDENT))
			.andExpect(status().isForbidden());
	}

	@Test
	void theRoutineIsServedWhenTheCourseHasOne() throws Exception {
		String routineFile = "lms-routine-" + UUID.randomUUID() + ".pdf";
		Files.write(storage.resolve(routineFile), PDF_BYTES);
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", List.of());
		LmsCourseDraft withRoutine = new LmsCourseDraft("Routine " + UUID.randomUUID(), "রুটিন", "s", "s", "d", "d", null, null,
				BigDecimal.ZERO, null, null, false, 3, new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), List.of(),
				new LmsPdfRef("Routine.pdf", PDF_BYTES.length, false, routineFile), List.of(section), null, null, null);
		UUID id = publish(withRoutine);
		asStudent(get("/api/v1/lms/courses/" + id + "/routine.pdf")).andExpect(status().isOk())
			.andExpect(header().string("Content-Type", "application/pdf"));
		UUID none = publish(draft("No routine " + UUID.randomUUID(), BigDecimal.ZERO, List.of()));
		asStudent(get("/api/v1/lms/courses/" + none + "/routine.pdf")).andExpect(status().isNotFound());
	}

}
