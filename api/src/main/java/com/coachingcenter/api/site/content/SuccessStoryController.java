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
import com.coachingcenter.api.site.content.SuccessStoryService.OpenPhoto;
import com.coachingcenter.api.site.content.SuccessStoryService.OrderInput;
import com.coachingcenter.api.site.content.SuccessStoryService.PublicStory;
import com.coachingcenter.api.site.content.SuccessStoryService.PublishInput;
import com.coachingcenter.api.site.content.SuccessStoryService.StaffStory;
import com.coachingcenter.api.site.content.SuccessStoryService.StoryInput;

/** Success stories: the public list and photos, and the staff screens (docs/success-stories/PLAN.md, section 3.3). */
@RestController
public class SuccessStoryController {

	private static final String PUBLIC_CACHE = "public, max-age=3600";

	private final SuccessStoryService stories;

	public SuccessStoryController(SuccessStoryService stories) {
		this.stories = stories;
	}

	@GetMapping("/api/v1/public/success-stories")
	public List<PublicStory> publicList() {
		return stories.publicList();
	}

	@GetMapping("/api/v1/public/success-stories/{id}/photo")
	public ResponseEntity<InputStreamResource> publicPhoto(@PathVariable UUID id, @RequestParam(required = false) String size) {
		OpenPhoto photo = stories.publicPhoto(id, size);
		return FileResponses.inline(photo.body(), "image/jpeg", photo.byteSize(), "photo", PUBLIC_CACHE);
	}

	@GetMapping("/api/v1/staff/success-stories")
	public List<StaffStory> list() {
		return stories.list();
	}

	@GetMapping("/api/v1/staff/success-stories/{id}")
	public StaffStory get(@PathVariable UUID id) {
		return stories.get(id);
	}

	@PostMapping("/api/v1/staff/success-stories")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffStory create(@RequestBody StoryInput body) {
		return stories.create(body);
	}

	@PutMapping("/api/v1/staff/success-stories/{id}")
	public StaffStory update(@PathVariable UUID id, @RequestBody StoryInput body) {
		return stories.update(id, body);
	}

	@PutMapping(path = "/api/v1/staff/success-stories/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffStory setPhoto(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return stories.setPhoto(id, file);
	}

	@DeleteMapping("/api/v1/staff/success-stories/{id}/photo")
	public StaffStory removePhoto(@PathVariable UUID id) {
		return stories.removePhoto(id);
	}

	@GetMapping("/api/v1/staff/success-stories/{id}/photo")
	public ResponseEntity<InputStreamResource> staffPhoto(@PathVariable UUID id, @RequestParam(required = false) String size) {
		OpenPhoto photo = stories.staffPhoto(id, size);
		return FileResponses.inline(photo.body(), "image/jpeg", photo.byteSize(), "photo", "private, max-age=300");
	}

	@PostMapping("/api/v1/staff/success-stories/{id}/publish")
	public StaffStory publish(@PathVariable UUID id, @RequestBody(required = false) PublishInput body) {
		return stories.publish(id, body);
	}

	@PostMapping("/api/v1/staff/success-stories/{id}/hide")
	public StaffStory hide(@PathVariable UUID id) {
		return stories.hide(id);
	}

	@PostMapping("/api/v1/staff/success-stories/order")
	public List<StaffStory> order(@RequestBody OrderInput body) {
		return stories.order(body);
	}

	@DeleteMapping("/api/v1/staff/success-stories/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		stories.delete(id);
	}

}
