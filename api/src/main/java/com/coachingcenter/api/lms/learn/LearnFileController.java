package com.coachingcenter.api.lms.learn;

import java.util.UUID;

import org.springframework.core.io.Resource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.lms.LmsCourseDraft;

/** The routine PDF of a course the viewer may read (plan section 10: the routine PDF for a published course). */
@RestController
public class LearnFileController {

	private final LearnCourseReader reader;

	private final LearnFiles files;

	public LearnFileController(LearnCourseReader reader, LearnFiles files) {
		this.reader = reader;
		this.files = files;
	}

	@GetMapping("/api/v1/lms/courses/{id}/routine.pdf")
	public ResponseEntity<Resource> routine(@PathVariable UUID id) {
		LmsCourseDraft draft = reader.readableDraft(id, LearnViewer.studentId());
		if (draft.routinePdf() == null || draft.routinePdf().storedName() == null) {
			throw LearnCourseReader.notFound();
		}
		return files.pdf(draft.routinePdf().storedName());
	}

}
