package com.coachingcenter.api.site.content;

import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.files.FileResponses;
import com.coachingcenter.api.site.content.BlogPublicService.CoverRef;
import com.coachingcenter.api.site.content.BlogPublicService.LikeState;
import com.coachingcenter.api.site.content.BlogPublicService.Page;
import com.coachingcenter.api.site.content.BlogPublicService.Post;
import com.coachingcenter.api.site.content.BlogPublicService.ViewState;

import jakarta.servlet.http.HttpServletRequest;

/**
 * The public blog (no sign-in). Reading is `GET /api/v1/public/**`, which the security rules already allow; liking is a PUT and a
 * DELETE that SecurityConfig allows by name, and so is counting a view (a POST). The browser's random id comes in the
 * {@code X-Browser-Id} header.
 */
@RestController
public class BlogPublicController {

	private static final String PUBLIC_CACHE = "public, max-age=3600";

	private final BlogPublicService blog;

	private final BlogStaffService staff;

	private final BlogCategoryService categories;

	public BlogPublicController(BlogPublicService blog, BlogStaffService staff, BlogCategoryService categories) {
		this.blog = blog;
		this.staff = staff;
		this.categories = categories;
	}

	@GetMapping("/api/v1/public/blog/posts")
	public Page list(@RequestParam(required = false) String kind, @RequestParam(required = false) String q,
			@RequestParam(required = false) UUID categoryId, @RequestParam(defaultValue = "0") int page,
			@RequestHeader(value = "X-Browser-Id", required = false) String browserId) {
		return blog.list(kind, q, categoryId, page, browserId);
	}

	/** The categories that have a published post, for the filter beside the search. */
	@GetMapping("/api/v1/public/blog/categories")
	public java.util.List<BlogCategoryService.Category> categories() {
		return categories.publicList();
	}

	@GetMapping("/api/v1/public/blog/posts/{id}")
	public Post get(@PathVariable UUID id, @RequestHeader(value = "X-Browser-Id", required = false) String browserId) {
		return blog.get(id, browserId);
	}

	@GetMapping("/api/v1/public/blog/posts/{id}/cover")
	public ResponseEntity<InputStreamResource> cover(@PathVariable UUID id) {
		CoverRef ref = blog.cover(id);
		BlogStaffService.OpenImage image = staff.open(ref.storedName(), ref.contentType(), ref.byteSize());
		if (image == null) {
			throw ContentSupport.notFound();
		}
		return FileResponses.inline(image.body(), image.contentType(), image.byteSize(), "cover", PUBLIC_CACHE);
	}

	@PutMapping("/api/v1/public/blog/posts/{id}/like")
	public LikeState like(@PathVariable UUID id, @RequestHeader(value = "X-Browser-Id", required = false) String browserId,
			HttpServletRequest request) {
		return blog.like(id, browserId, address(request));
	}

	@DeleteMapping("/api/v1/public/blog/posts/{id}/like")
	public LikeState unlike(@PathVariable UUID id, @RequestHeader(value = "X-Browser-Id", required = false) String browserId) {
		return blog.unlike(id, browserId);
	}

	/** Counts one view (an open of the post page, or a press of Play). No sign-in; the page is 404 unless it is published. */
	@PostMapping("/api/v1/public/blog/posts/{id}/view")
	public ViewState view(@PathVariable UUID id) {
		return blog.countView(id);
	}

	/** The caller's network address: the first of X-Forwarded-For when the proxy sets it, else the socket's. */
	private static String address(HttpServletRequest request) {
		String forwarded = request.getHeader("X-Forwarded-For");
		if (forwarded != null && !forwarded.isBlank()) {
			return forwarded.split(",")[0].trim();
		}
		return request.getRemoteAddr();
	}

}
