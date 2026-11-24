package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.require;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.files.FileResponses;
import com.coachingcenter.api.lms.staff.LmsUploadService.OpenFile;
import com.coachingcenter.api.lms.staff.LmsUploadService.UploadView;

/**
 * Course uploads: the PDF and picture upload (LMS_EDIT), the staff view of a stored file (LMS_READ), and the public picture of a course
 * (a cover or an instructor photo, served while the course switch is on; no sign-in).
 */
@RestController
public class LmsUploadController {

	private final LmsUploadService uploads;

	private final PermissionChecker permissions;

	public LmsUploadController(LmsUploadService uploads, PermissionChecker permissions) {
		this.uploads = uploads;
		this.permissions = permissions;
	}

	@PostMapping(value = "/api/v1/staff/lms/uploads", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public UploadView upload(@RequestParam("kind") String kind, @RequestParam("file") MultipartFile file) {
		require(permissions, Permissions.LMS_EDIT);
		return uploads.upload(kind, file);
	}

	@GetMapping("/api/v1/staff/lms/files/{storedName}")
	public ResponseEntity<InputStreamResource> staffFile(@PathVariable String storedName) {
		require(permissions, Permissions.LMS_READ);
		OpenFile file = uploads.openForStaff(storedName);
		return FileResponses.inline(file.body(), file.contentType(), file.byteSize(), file.name(), "private, no-cache");
	}

	/** A cover or an instructor photo. The stored name is random, so the picture is cached by the browser for a day. */
	@GetMapping("/api/v1/public/lms/files/{storedName}")
	public ResponseEntity<InputStreamResource> publicImage(@PathVariable String storedName) {
		OpenFile file = uploads.openPublicImage(storedName);
		return FileResponses.inline(file.body(), file.contentType(), file.byteSize(), file.name(), "public, max-age=86400");
	}

}
