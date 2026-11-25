package com.coachingcenter.api.lms.learn;

import java.util.List;
import java.util.UUID;

import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsPdfRef;


/** The signed-in student's learn routes (contracts section 3, "Public and student"). Staff tokens get 403. */
@RestController
public class LearnStudentController {

	private final LearnItemService items;

	private final LearnMyCoursesService myCourses;

	private final LearnFiles files;

	public LearnStudentController(LearnItemService items, LearnMyCoursesService myCourses, LearnFiles files) {
		this.items = items;
		this.myCourses = myCourses;
		this.files = files;
	}

	@GetMapping("/api/v1/me/lms/courses")
	public List<LearnViews.MyCourse> myCourses() {
		return myCourses.myCourses();
	}

	@GetMapping("/api/v1/me/lms/items/{id}")
	public LearnViews.ItemDetail item(@PathVariable UUID id) {
		return items.detail(id);
	}

	@GetMapping("/api/v1/me/lms/items/{id}/play")
	public LearnViews.Play play(@PathVariable UUID id) {
		return items.play(id);
	}

	@PostMapping("/api/v1/me/lms/items/{id}/progress")
	public LearnViews.ProgressResult progress(@PathVariable UUID id, @RequestBody(required = false) LearnProgressReport report) {
		return items.report(id, report);
	}

	/** The item's PDF, or attachment N of it, shown inline (the viewing copy when one is ready). */
	@GetMapping("/api/v1/me/lms/items/{id}/file")
	public ResponseEntity<Resource> file(@PathVariable UUID id, @RequestParam(name = "attachment", required = false) Integer attachment) {
		LmsPdfRef file = items.file(id, attachment)
			.orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found."));
		return files.pdf(file.storedName());
	}

}
