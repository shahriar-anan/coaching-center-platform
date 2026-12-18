package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.actorId;
import static com.coachingcenter.api.site.content.ContentSupport.denied;
import static com.coachingcenter.api.site.content.ContentSupport.hasText;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.text;
import static com.coachingcenter.api.site.content.ContentSupport.tooLarge;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.exams.RichTextSanitizer;
import com.coachingcenter.api.files.ExamImageStorage;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.staff.LmsYoutubeService;

/**
 * The blog for the staff screens (docs/ui-overhaul/blog-materials-plan.md, section 3). A post is an article (rich text, optional
 * cover and summary) or a video (a YouTube link, a short optional summary, no main content). It is written in one language.
 * Drafts need SITE_NOTICE_EDIT; a post that is published or hidden, and publishing, hiding, pinning and deleting, need
 * SITE_NOTICE_PUBLISH (the Master Admin), the notice board's rule.
 */
@Service
public class BlogStaffService {

	static final String ENTITY = "BLOG_POST";

	static final int MAX_TITLE = 300;

	static final int MAX_SUMMARY = 600;

	static final int MAX_WRITER_NAME = 120;

	/** The largest cover the admin may upload; the image pipeline re-encodes it. */
	static final long MAX_COVER_UPLOAD_BYTES = 8L * 1024 * 1024;

	/** The largest cover after re-encoding. */
	static final long MAX_COVER_BYTES = 2L * 1024 * 1024;

	private static final Pattern YOUTUBE_ID = Pattern.compile(
			"(?:youtu\\.be/|youtube(?:-nocookie)?\\.com/(?:watch\\?(?:.*&)?v=|embed/|shorts/|live/))([A-Za-z0-9_-]{11})");

	private static final String SELECT = """
			select p.id, p.kind, p.language, p.title, p.summary, p.writer_name, %s as body, p.youtube_id, p.cover_stored_name,
			       p.status, p.pinned, p.published_at, p.created_at, p.updated_at,
			       (select count(*) from blog_likes l where l.post_id = p.id) as like_count,
			       (select count(*) from blog_comments c where c.post_id = p.id and c.deleted_at is null) as comment_count,
			       p.view_count, p.category_id
			from blog_posts p
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final PermissionChecker permissions;

	private final RichTextSanitizer sanitizer;

	private final ExamImageStorage images;

	private final LocalFileStorage fileStorage;

	private final LmsYoutubeService youtube;

	private final BlogCategoryService categories;

	public BlogStaffService(JdbcTemplate jdbc, AuditRecorder audit, PermissionChecker permissions, RichTextSanitizer sanitizer,
			ExamImageStorage images, LocalFileStorage fileStorage, LmsYoutubeService youtube, BlogCategoryService categories) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.permissions = permissions;
		this.sanitizer = sanitizer;
		this.images = images;
		this.fileStorage = fileStorage;
		this.youtube = youtube;
		this.categories = categories;
	}

	/**
	 * What the editor sends. A video sends {@code youtubeUrl}; an article sends {@code body}. {@code writerName} is optional and is
	 * kept for articles only. {@code categoryId} is optional: null means no category.
	 */
	public record PostInput(String kind, String language, String title, String summary, String body, String youtubeUrl,
			String writerName, UUID categoryId) {
	}

	/** One post as the staff screens show it. {@code body} is null in the list. */
	public record StaffPost(UUID id, String kind, String language, String title, String summary, String writerName, String body,
			String youtubeId, String coverUrl, String status, boolean pinned, Instant publishedAt, Instant createdAt,
			Instant updatedAt, long likeCount, long commentCount, long viewCount, UUID categoryId) {
	}

	/** The pinned posts first, then the newest. Either filter may be null. */
	@Transactional(readOnly = true)
	public List<StaffPost> list(String kind, String status) {
		requireEdit();
		List<Object> args = new ArrayList<>();
		StringBuilder where = new StringBuilder(" where p.deleted_at is null");
		if (kind != null && !kind.isBlank()) {
			where.append(" and p.kind = ?");
			args.add(kind);
		}
		if (status != null && !status.isBlank()) {
			where.append(" and p.status = ?");
			args.add(status);
		}
		return jdbc.query(SELECT.formatted("null") + where + " order by p.pinned desc, p.created_at desc",
				BlogStaffService::post, args.toArray());
	}

	@Transactional(readOnly = true)
	public StaffPost get(UUID id) {
		requireEdit();
		return find(id);
	}

	@Transactional
	public StaffPost create(PostInput input) {
		requireEdit();
		Clean clean = clean(input, null);
		UUID id = UUID.randomUUID();
		UUID actor = actorId();
		jdbc.update("""
				insert into blog_posts (id, kind, language, title, summary, writer_name, body, youtube_id, category_id, status, created_by,
				    updated_by)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)
				""", id, clean.kind(), clean.language(), clean.title(), clean.summary(), clean.writerName(), clean.body(),
				clean.youtubeId(), clean.categoryId(), actor, actor);
		audit.record("BLOG_POST_CREATED", ENTITY, id);
		return find(id);
	}

	/** Saves the texts. The kind cannot change. A published or hidden post needs the Master Admin. */
	@Transactional
	public StaffPost update(UUID id, PostInput input) {
		Row row = lock(id);
		requireFor(row.status());
		Clean clean = clean(input, row);
		jdbc.update("""
				update blog_posts set language = ?, title = ?, summary = ?, writer_name = ?, body = ?, youtube_id = ?, category_id = ?,
				    updated_by = ?, updated_at = now()
				where id = ?
				""", clean.language(), clean.title(), clean.summary(), clean.writerName(), clean.body(), clean.youtubeId(),
				clean.categoryId(), actorId(), id);
		audit.record("BLOG_POST_UPDATED", ENTITY, id);
		return find(id);
	}

	/** Shows the post to visitors. An article needs its main content. */
	@Transactional
	public StaffPost publish(UUID id) {
		requirePublish();
		Row row = lock(id);
		if ("ARTICLE".equals(row.kind()) && !hasText(row.body())) {
			throw validation("body", "An article needs its main content before it is published.");
		}
		jdbc.update("""
				update blog_posts set status = 'PUBLISHED', published_at = coalesce(published_at, now()), updated_by = ?,
				    updated_at = now()
				where id = ?
				""", actorId(), id);
		audit.record("BLOG_POST_PUBLISHED", ENTITY, id);
		return find(id);
	}

	/** Takes a published post off the site. It can be published again. */
	@Transactional
	public StaffPost hide(UUID id) {
		requirePublish();
		Row row = lock(id);
		if (!"PUBLISHED".equals(row.status())) {
			throw LmsErrors.refuse("notPublished");
		}
		jdbc.update("update blog_posts set status = 'HIDDEN', pinned = false, updated_by = ?, updated_at = now() where id = ?",
				actorId(), id);
		audit.record("BLOG_POST_HIDDEN", ENTITY, id);
		return find(id);
	}

	/** Pins or unpins a published post, which then sits first in the list. */
	@Transactional
	public StaffPost pin(UUID id, boolean pinned) {
		requirePublish();
		Row row = lock(id);
		if (pinned && !"PUBLISHED".equals(row.status())) {
			throw LmsErrors.refuse("notPublished");
		}
		jdbc.update("update blog_posts set pinned = ?, updated_by = ?, updated_at = now() where id = ?", pinned, actorId(), id);
		audit.record("BLOG_POST_PIN_CHANGED", ENTITY, id);
		return find(id);
	}

	/** Soft delete. The cover file goes after the commit. */
	@Transactional
	public void delete(UUID id) {
		requirePublish();
		Row row = lock(id);
		jdbc.update("update blog_posts set deleted_at = now(), pinned = false, updated_by = ?, updated_at = now() where id = ?",
				actorId(), id);
		if (row.coverStoredName() != null) {
			fileStorage.commitReplacement(null, row.coverStoredName());
		}
		audit.record("BLOG_POST_DELETED", ENTITY, id);
	}

	/** Sets the cover of an article, replacing an earlier one. A video has no cover: YouTube's thumbnail is used. */
	@Transactional
	public StaffPost setCover(UUID id, MultipartFile file) {
		Row row = lock(id);
		requireFor(row.status());
		if (!"ARTICLE".equals(row.kind())) {
			throw validation("file", "Only an article has a cover.");
		}
		if (file == null || file.isEmpty()) {
			throw validation("file", "Choose an image to upload.");
		}
		if (file.getSize() > MAX_COVER_UPLOAD_BYTES) {
			throw tooLarge();
		}
		ExamImageStorage.StoredExamImage stored = images.store(file);
		// Registered straight away: the old file goes after a commit, the new one goes after a rollback.
		fileStorage.commitReplacement(stored.storedFileName(), row.coverStoredName());
		if (stored.byteSize() > MAX_COVER_BYTES) {
			throw tooLarge();
		}
		jdbc.update("""
				update blog_posts set cover_stored_name = ?, cover_content_type = ?, cover_byte_size = ?, updated_by = ?,
				    updated_at = now()
				where id = ?
				""", stored.storedFileName(), stored.contentType(), stored.byteSize(), actorId(), id);
		audit.record("BLOG_POST_COVER_CHANGED", ENTITY, id);
		return find(id);
	}

	@Transactional
	public StaffPost removeCover(UUID id) {
		Row row = lock(id);
		requireFor(row.status());
		if (row.coverStoredName() != null) {
			jdbc.update("""
					update blog_posts set cover_stored_name = null, cover_content_type = null, cover_byte_size = null, updated_by = ?,
					    updated_at = now()
					where id = ?
					""", actorId(), id);
			fileStorage.commitReplacement(null, row.coverStoredName());
			audit.record("BLOG_POST_COVER_CHANGED", ENTITY, id);
		}
		return find(id);
	}

	/** The cover of any post that is not deleted, for the editor's preview. */
	@Transactional(readOnly = true)
	public OpenImage openCover(UUID id) {
		requireEdit();
		List<OpenImage> found = jdbc.query("""
				select cover_stored_name, cover_content_type, cover_byte_size from blog_posts
				where id = ? and deleted_at is null and cover_stored_name is not null
				""", (rs, i) -> open(rs.getString(1), rs.getString(2), rs.getLong(3)), id);
		if (found.isEmpty() || found.get(0) == null) {
			throw notFound();
		}
		return found.get(0);
	}

	/** A file's bytes, ready for {@code FileResponses}. */
	public record OpenImage(InputStream body, String contentType, long byteSize) {
	}

	OpenImage open(String storedName, String contentType, long byteSize) {
		Path path = fileStorage.resolve(storedName);
		if (!Files.exists(path)) {
			return null;
		}
		try {
			return new OpenImage(Files.newInputStream(path), contentType, byteSize);
		}
		catch (IOException exception) {
			return null;
		}
	}

	// ---------------------------------------------------------------------------------------------------------------

	private record Row(String kind, String status, String body, String coverStoredName, String youtubeId) {
	}

	private record Clean(String kind, String language, String title, String summary, String writerName, String body,
			String youtubeId, UUID categoryId) {
	}

	private Row lock(UUID id) {
		List<Row> rows = jdbc.query("""
				select kind, status, body, cover_stored_name, youtube_id from blog_posts
				where id = ? and deleted_at is null for update
				""", (rs, i) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private StaffPost find(UUID id) {
		List<StaffPost> rows = jdbc.query(SELECT.formatted("p.body") + " where p.id = ? and p.deleted_at is null",
				BlogStaffService::post, id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	/** Checks and cleans the input. {@code existing} is the saved post when updating: the kind and a same video link are kept. */
	private Clean clean(PostInput input, Row existing) {
		if (input == null) {
			throw validation("kind", "This is required.");
		}
		String kind = existing != null ? existing.kind() : input.kind();
		if (!"ARTICLE".equals(kind) && !"VIDEO".equals(kind)) {
			throw validation("kind", "Choose article or video.");
		}
		String language = input.language() == null ? "" : input.language().trim().toUpperCase();
		if (!"EN".equals(language) && !"BN".equals(language)) {
			throw validation("language", "Choose English or Bangla.");
		}
		String title = text(input.title(), "title", MAX_TITLE, true);
		String summary = text(input.summary(), "summary", MAX_SUMMARY, false);
		UUID categoryId = input.categoryId();
		if (categoryId != null) {
			categories.requireExists(categoryId);
		}
		if ("VIDEO".equals(kind)) {
			return new Clean(kind, language, title, summary, null, null, videoId(input.youtubeUrl(), existing), categoryId);
		}
		String writerName = text(input.writerName(), "writerName", MAX_WRITER_NAME, false);
		String body = sanitizer.clean(input.body() == null ? "" : input.body().trim());
		if (!hasText(body)) {
			throw validation("body", "Write the main content.");
		}
		return new Clean(kind, language, title, summary, writerName, body, null, categoryId);
	}

	/** The video's id. A link to the video already saved is not checked with YouTube again. */
	private String videoId(String url, Row existing) {
		if (url == null || url.isBlank()) {
			throw validation("youtubeUrl", "Paste the YouTube link.");
		}
		Matcher match = YOUTUBE_ID.matcher(url.trim());
		if (match.find() && existing != null && match.group(1).equals(existing.youtubeId())) {
			return existing.youtubeId();
		}
		LmsYoutubeService.YoutubeCheck check = youtube.check(url.trim());
		if (!check.ok()) {
			String reason = check.reason() == null ? "UNAVAILABLE" : check.reason();
			throw new ApiException(ErrorCode.INVALID_YOUTUBE_URL, HttpStatus.BAD_REQUEST, reason);
		}
		return check.videoId();
	}

	private void requireEdit() {
		if (!permissions.has(Permissions.SITE_NOTICE_EDIT)) {
			throw denied();
		}
	}

	private void requirePublish() {
		if (!permissions.has(Permissions.SITE_NOTICE_PUBLISH)) {
			throw denied();
		}
	}

	/** A draft needs the edit permission; a published or hidden post, the publish permission. */
	private void requireFor(String status) {
		if ("DRAFT".equals(status)) {
			requireEdit();
		}
		else {
			requirePublish();
		}
	}

	private static StaffPost post(ResultSet rs, int row) throws SQLException {
		UUID id = rs.getObject("id", UUID.class);
		String cover = rs.getString("cover_stored_name") == null ? null
				: "/api/v1/staff/blog/posts/" + id + "/cover?v=" + rs.getTimestamp("updated_at").getTime();
		return new StaffPost(id, rs.getString("kind"), rs.getString("language"), rs.getString("title"), rs.getString("summary"),
				rs.getString("writer_name"), rs.getString("body"), rs.getString("youtube_id"), cover, rs.getString("status"),
				rs.getBoolean("pinned"), instant(rs, "published_at"), instant(rs, "created_at"), instant(rs, "updated_at"),
				rs.getLong("like_count"), rs.getLong("comment_count"), rs.getLong("view_count"),
				rs.getObject("category_id", UUID.class));
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		var value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
