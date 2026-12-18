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
import com.coachingcenter.api.site.content.BlogStaffService.OpenImage;
import com.coachingcenter.api.site.content.BlogStaffService.PostInput;
import com.coachingcenter.api.site.content.BlogStaffService.StaffPost;

/** The blog for the staff screens. The service checks the permission for each action (see {@link BlogStaffService}). */
@RestController
public class BlogStaffController {

	private final BlogStaffService posts;

	private final BlogCategoryService categories;

	public BlogStaffController(BlogStaffService posts, BlogCategoryService categories) {
		this.posts = posts;
		this.categories = categories;
	}

	@GetMapping("/api/v1/staff/blog/categories")
	public List<BlogCategoryService.Category> categoryList() {
		return categories.staffList();
	}

	@PostMapping("/api/v1/staff/blog/categories")
	@ResponseStatus(HttpStatus.CREATED)
	public BlogCategoryService.Category categoryCreate(@RequestBody BlogCategoryService.CategoryInput body) {
		return categories.create(body);
	}

	@PutMapping("/api/v1/staff/blog/categories/{id}")
	public BlogCategoryService.Category categoryUpdate(@PathVariable UUID id, @RequestBody BlogCategoryService.CategoryInput body) {
		return categories.update(id, body);
	}

	@DeleteMapping("/api/v1/staff/blog/categories/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void categoryDelete(@PathVariable UUID id) {
		categories.delete(id);
	}

	public record PinInput(boolean pinned) {
	}

	@GetMapping("/api/v1/staff/blog/posts")
	public List<StaffPost> list(@RequestParam(required = false) String kind, @RequestParam(required = false) String status) {
		return posts.list(kind, status);
	}

	@GetMapping("/api/v1/staff/blog/posts/{id}")
	public StaffPost get(@PathVariable UUID id) {
		return posts.get(id);
	}

	@PostMapping("/api/v1/staff/blog/posts")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffPost create(@RequestBody PostInput body) {
		return posts.create(body);
	}

	@PutMapping("/api/v1/staff/blog/posts/{id}")
	public StaffPost update(@PathVariable UUID id, @RequestBody PostInput body) {
		return posts.update(id, body);
	}

	@PostMapping("/api/v1/staff/blog/posts/{id}/publish")
	public StaffPost publish(@PathVariable UUID id) {
		return posts.publish(id);
	}

	@PostMapping("/api/v1/staff/blog/posts/{id}/hide")
	public StaffPost hide(@PathVariable UUID id) {
		return posts.hide(id);
	}

	@PostMapping("/api/v1/staff/blog/posts/{id}/pin")
	public StaffPost pin(@PathVariable UUID id, @RequestBody PinInput body) {
		return posts.pin(id, body.pinned());
	}

	@DeleteMapping("/api/v1/staff/blog/posts/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		posts.delete(id);
	}

	@PutMapping(path = "/api/v1/staff/blog/posts/{id}/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffPost setCover(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return posts.setCover(id, file);
	}

	@DeleteMapping("/api/v1/staff/blog/posts/{id}/cover")
	public StaffPost removeCover(@PathVariable UUID id) {
		return posts.removeCover(id);
	}

	@GetMapping("/api/v1/staff/blog/posts/{id}/cover")
	public ResponseEntity<InputStreamResource> cover(@PathVariable UUID id) {
		OpenImage image = posts.openCover(id);
		return FileResponses.inline(image.body(), image.contentType(), image.byteSize(), "cover", "private, max-age=300");
	}

}
