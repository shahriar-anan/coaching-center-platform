package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.require;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.staff.LmsYoutubeService.YoutubeCheck;

/** The two lookups the course editor makes while a draft is open: a YouTube link check, and the exam picker (LMS_EDIT). */
@RestController
public class LmsLookupController {

	private final LmsYoutubeService youtube;

	private final LmsExamOptionService exams;

	private final PermissionChecker permissions;

	public LmsLookupController(LmsYoutubeService youtube, LmsExamOptionService exams, PermissionChecker permissions) {
		this.youtube = youtube;
		this.exams = exams;
		this.permissions = permissions;
	}

	@GetMapping("/api/v1/staff/lms/youtube")
	public YoutubeCheck youtube(@RequestParam(value = "url", required = false) String url) {
		require(permissions, Permissions.LMS_EDIT);
		return youtube.check(url);
	}

	@GetMapping("/api/v1/staff/lms/exam-options")
	public List<LmsExamRef> examOptions(@RequestParam(value = "q", required = false) String q) {
		require(permissions, Permissions.LMS_EDIT);
		return exams.options(q);
	}

}
