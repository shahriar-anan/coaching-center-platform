package com.coachingcenter.api.site.content;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.site.content.BlogCommentService.Comment;
import com.coachingcenter.api.site.content.BlogCommentService.CommentInput;
import com.coachingcenter.api.site.content.BlogCommentService.CommentPage;
import com.coachingcenter.api.site.content.BlogCommentService.StaffCommentPage;

/**
 * Blog comments. Reading is under `GET /api/v1/public/**` (open to all); writing and deleting one's own comment need a sign-in
 * (the default rule). The staff list and moderation check their permission in {@link BlogCommentService}.
 */
@RestController
public class BlogCommentController {

	private final BlogCommentService comments;

	public BlogCommentController(BlogCommentService comments) {
		this.comments = comments;
	}

	@GetMapping("/api/v1/public/blog/posts/{id}/comments")
	public CommentPage list(@PathVariable UUID id, @RequestParam(defaultValue = "0") int page) {
		return comments.list(id, page);
	}

	@PostMapping("/api/v1/blog/posts/{id}/comments")
	@ResponseStatus(HttpStatus.CREATED)
	public Comment create(@PathVariable UUID id, @RequestBody CommentInput body) {
		return comments.create(id, body);
	}

	@DeleteMapping("/api/v1/blog/comments/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteOwn(@PathVariable UUID id) {
		comments.deleteOwn(id);
	}

	@GetMapping("/api/v1/staff/blog/comments")
	public StaffCommentPage staffList(@RequestParam(required = false) String status, @RequestParam(required = false) UUID postId,
			@RequestParam(defaultValue = "0") int page) {
		return comments.staffList(status, postId, page);
	}

	@PostMapping("/api/v1/staff/blog/comments/{id}/hide")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void hide(@PathVariable UUID id) {
		comments.setHidden(id, true);
	}

	@PostMapping("/api/v1/staff/blog/comments/{id}/show")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void show(@PathVariable UUID id) {
		comments.setHidden(id, false);
	}

	@DeleteMapping("/api/v1/staff/blog/comments/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void staffDelete(@PathVariable UUID id) {
		comments.staffDelete(id);
	}

}
