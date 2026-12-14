package com.coachingcenter.api.site.content;

import java.util.List;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.files.FileResponses;
import com.coachingcenter.api.site.content.MaterialPublicService.PublicMaterial;
import com.coachingcenter.api.site.content.MaterialPublicService.PublicTopic;
import com.coachingcenter.api.site.content.MaterialStaffService.MaterialInput;
import com.coachingcenter.api.site.content.MaterialStaffService.OpenPdf;
import com.coachingcenter.api.site.content.MaterialStaffService.Order;
import com.coachingcenter.api.site.content.MaterialStaffService.StaffMaterial;
import com.coachingcenter.api.site.content.MaterialStaffService.Topic;
import com.coachingcenter.api.site.content.MaterialStaffService.TopicInput;

/** Materials: the staff screens (the service checks each permission) and the public page (no sign-in, `GET /api/v1/public/**`). */
@RestController
public class MaterialController {

	private static final String PUBLIC_CACHE = "public, max-age=3600";

	private final MaterialStaffService staff;

	private final MaterialPublicService pub;

	public MaterialController(MaterialStaffService staff, MaterialPublicService pub) {
		this.staff = staff;
		this.pub = pub;
	}

	// ---- staff ----------------------------------------------------------------------------------------------------

	@GetMapping("/api/v1/staff/materials/topics")
	public List<Topic> topics() {
		return staff.topics();
	}

	@PostMapping("/api/v1/staff/materials/topics")
	@ResponseStatus(HttpStatus.CREATED)
	public Topic createTopic(@RequestBody TopicInput body) {
		return staff.createTopic(body);
	}

	@PutMapping("/api/v1/staff/materials/topics/{id}")
	public Topic updateTopic(@PathVariable UUID id, @RequestBody TopicInput body) {
		return staff.updateTopic(id, body);
	}

	@DeleteMapping("/api/v1/staff/materials/topics/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteTopic(@PathVariable UUID id) {
		staff.deleteTopic(id);
	}

	@GetMapping("/api/v1/staff/materials")
	public List<StaffMaterial> list(@RequestParam(required = false) UUID topic, @RequestParam(required = false) String status) {
		return staff.list(topic, status);
	}

	@PostMapping("/api/v1/staff/materials/order")
	public List<StaffMaterial> order(@RequestBody Order body) {
		return staff.order(body);
	}

	@GetMapping("/api/v1/staff/materials/{id}")
	public StaffMaterial get(@PathVariable UUID id) {
		return staff.get(id);
	}

	@PostMapping("/api/v1/staff/materials")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffMaterial create(@RequestBody MaterialInput body) {
		return staff.create(body);
	}

	@PutMapping("/api/v1/staff/materials/{id}")
	public StaffMaterial update(@PathVariable UUID id, @RequestBody MaterialInput body) {
		return staff.update(id, body);
	}

	@PostMapping("/api/v1/staff/materials/{id}/publish")
	public StaffMaterial publish(@PathVariable UUID id) {
		return staff.publish(id);
	}

	@PostMapping("/api/v1/staff/materials/{id}/hide")
	public StaffMaterial hide(@PathVariable UUID id) {
		return staff.hide(id);
	}

	@DeleteMapping("/api/v1/staff/materials/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		staff.delete(id);
	}

	@PutMapping(path = "/api/v1/staff/materials/{id}/file", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffMaterial setFile(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return staff.setFile(id, file);
	}

	@GetMapping("/api/v1/staff/materials/{id}/file")
	public ResponseEntity<InputStreamResource> staffFile(@PathVariable UUID id,
			@RequestParam(required = false) String download) {
		OpenPdf pdf = staff.openFile(id);
		return "1".equals(download)
				? FileResponses.attachment(pdf.body(), "application/pdf", pdf.byteSize(), pdf.fileName(), "private, max-age=300")
				: FileResponses.inline(pdf.body(), "application/pdf", pdf.byteSize(), pdf.fileName(), "private, max-age=300");
	}

	// ---- public ---------------------------------------------------------------------------------------------------

	@GetMapping("/api/v1/public/materials/topics")
	public List<PublicTopic> publicTopics() {
		return pub.topics();
	}

	@GetMapping("/api/v1/public/materials")
	public List<PublicMaterial> publicList(@RequestParam(required = false) UUID topic, @RequestParam(required = false) String q) {
		return pub.list(topic, q);
	}

	/** The PDF of a published material: shown in the browser, or saved when {@code download=1}. */
	@GetMapping("/api/v1/public/materials/{id}/file")
	public ResponseEntity<InputStreamResource> publicFile(@PathVariable UUID id,
			@RequestParam(required = false) String download) {
		boolean save = "1".equals(download);
		OpenPdf pdf = pub.file(id, save);
		return save ? FileResponses.attachment(pdf.body(), "application/pdf", pdf.byteSize(), pdf.fileName(), PUBLIC_CACHE)
				: FileResponses.inline(pdf.body(), "application/pdf", pdf.byteSize(), pdf.fileName(), PUBLIC_CACHE);
	}

}
