package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.actor;
import static com.coachingcenter.api.site.content.ContentSupport.actorId;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.require;
import static com.coachingcenter.api.site.content.ContentSupport.text;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.lms.LmsErrors;

/**
 * Comments on blog posts (13 Dec 2026). Anyone can read them; a signed-in user writes one, and it shows at once. One level of
 * replies: a reply to a reply is attached to the top-level comment it sits under. The author can delete their own comment. Staff
 * with SITE_NOTICE_EDIT (Master and System Admin) hide or show a comment; deleting someone else's comment needs SITE_NOTICE_PUBLISH
 * (the Master Admin), the blog's rule for deleting. A hidden or deleted top-level comment takes its replies off the page with it.
 */
@Service
public class BlogCommentService {

	static final String ENTITY = "BLOG_COMMENT";

	static final int MAX_BODY = 2000;

	/** Top-level comments per page on the post page. */
	static final int PAGE_SIZE = 20;

	/** Rows per page on the staff list. */
	static final int STAFF_PAGE_SIZE = 50;

	/** One account may post at most this many comments in {@value #WINDOW_MINUTES} minutes. */
	static final int COMMENTS_PER_WINDOW = 10;

	static final int WINDOW_MINUTES = 10;

	/** The author's shown name: the student's or the admin's profile name, else the instructor's, else a neutral word. */
	private static final String AUTHOR_NAME = """
			coalesce((select sp.full_name from student_profiles sp where sp.user_id = c.author_id),
			         (select ap.full_name from admin_profiles ap where ap.user_id = c.author_id),
			         (select li.name_en from lms_instructors li where li.user_id = c.author_id limit 1), 'Member')
			""";

	private static final String PUBLIC_SELECT = """
			select c.id, c.parent_id, c.author_id, c.body, c.created_at, u.role, %s as author_name
			from blog_comments c join users u on u.id = c.author_id
			""".formatted(AUTHOR_NAME);

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final PermissionChecker permissions;

	public BlogCommentService(JdbcTemplate jdbc, AuditRecorder audit, PermissionChecker permissions) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.permissions = permissions;
	}

	/** One comment on the post page. {@code staff} marks a comment written by the centre's staff; {@code mine}, the caller's own. */
	public record Comment(UUID id, UUID parentId, String authorName, boolean staff, boolean mine, String body, Instant createdAt,
			List<Comment> replies) {
	}

	/** A page of top-level comments with their replies. {@code total} counts every shown comment, replies included. */
	public record CommentPage(List<Comment> items, boolean hasMore, long total) {
	}

	public record CommentInput(String body, UUID parentId) {
	}

	/** One comment on the staff list, with the post it belongs to. */
	public record StaffComment(UUID id, UUID postId, String postTitle, UUID parentId, String authorName, String authorRole,
			String body, String status, Instant createdAt) {
	}

	public record StaffCommentPage(List<StaffComment> items, boolean hasMore) {
	}

	// ---- The post page ----

	/** The shown comments of a published post, newest top-level comment first; the replies under each, oldest first. */
	@Transactional(readOnly = true)
	public CommentPage list(UUID postId, int page) {
		requirePublished(postId);
		UUID me = callerId();
		List<Row> top = jdbc.query(PUBLIC_SELECT + """
				where c.post_id = ? and c.parent_id is null and c.deleted_at is null and c.status = 'VISIBLE'
				order by c.created_at desc, c.id limit ? offset ?
				""", BlogCommentService::row, postId, PAGE_SIZE + 1, Math.max(0, page) * PAGE_SIZE);
		boolean more = top.size() > PAGE_SIZE;
		if (more) {
			top = top.subList(0, PAGE_SIZE);
		}
		Map<UUID, List<Comment>> replies = new LinkedHashMap<>();
		if (!top.isEmpty()) {
			List<Object> args = new ArrayList<>();
			StringBuilder marks = new StringBuilder();
			for (Row row : top) {
				marks.append(marks.isEmpty() ? "?" : ", ?");
				args.add(row.id());
			}
			jdbc.query(PUBLIC_SELECT + " where c.parent_id in (" + marks + """
					) and c.deleted_at is null and c.status = 'VISIBLE' order by c.created_at, c.id
					""", (ResultSet rs) -> {
				Row reply = row(rs, 0);
				replies.computeIfAbsent(reply.parentId(), key -> new ArrayList<>()).add(reply.toComment(me, List.of()));
			}, args.toArray());
		}
		List<Comment> items = top.stream().map(row -> row.toComment(me, replies.getOrDefault(row.id(), List.of()))).toList();
		Long total = jdbc.queryForObject("""
				select count(*) from blog_comments c
				where c.post_id = ? and c.deleted_at is null and c.status = 'VISIBLE'
				  and (c.parent_id is null or exists (select 1 from blog_comments p
				       where p.id = c.parent_id and p.deleted_at is null and p.status = 'VISIBLE'))
				""", Long.class, postId);
		return new CommentPage(items, more, total == null ? 0 : total);
	}

	/** Adds the caller's comment, or a reply when {@code parentId} is given. */
	@Transactional
	public Comment create(UUID postId, CommentInput input) {
		UUID author = actorId();
		requirePublished(postId);
		String body = text(input == null ? null : input.body(), "body", MAX_BODY, true);
		UUID parent = null;
		if (input.parentId() != null) {
			List<UUID[]> rows = jdbc.query("""
					select id, parent_id from blog_comments
					where id = ? and post_id = ? and deleted_at is null and status = 'VISIBLE'
					""", (rs, i) -> new UUID[] { rs.getObject(1, UUID.class), rs.getObject(2, UUID.class) }, input.parentId(), postId);
			if (rows.isEmpty()) {
				throw validation("parentId", "The comment you replied to is no longer there.");
			}
			// One level of replies: a reply to a reply goes under the same top-level comment.
			parent = rows.get(0)[1] != null ? rows.get(0)[1] : rows.get(0)[0];
		}
		Long recent = jdbc.queryForObject("""
				select count(*) from blog_comments where author_id = ? and created_at > now() - make_interval(mins => ?)
				""", Long.class, author, WINDOW_MINUTES);
		if (recent != null && recent >= COMMENTS_PER_WINDOW) {
			throw LmsErrors.refuse("commentTooFast");
		}
		UUID id = UUID.randomUUID();
		jdbc.update("insert into blog_comments (id, post_id, parent_id, author_id, body) values (?, ?, ?, ?, ?)", id, postId, parent,
				author, body);
		return jdbc.query(PUBLIC_SELECT + " where c.id = ?", BlogCommentService::row, id).get(0).toComment(author, List.of());
	}

	/** Deletes the caller's own comment. Someone else's comment is 404 here; staff use the staff delete. */
	@Transactional
	public void deleteOwn(UUID commentId) {
		UUID me = actorId();
		int changed = jdbc.update("""
				update blog_comments set deleted_at = now(), deleted_by = ?
				where id = ? and author_id = ? and deleted_at is null
				""", me, commentId, me);
		if (changed == 0) {
			throw notFound();
		}
	}

	// ---- The staff list ----

	/** Every comment that is not deleted, newest first. {@code status} is VISIBLE, HIDDEN or null for both. */
	@Transactional(readOnly = true)
	public StaffCommentPage staffList(String status, UUID postId, int page) {
		require(permissions, Permissions.SITE_NOTICE_EDIT);
		List<Object> args = new ArrayList<>();
		StringBuilder where = new StringBuilder(" where c.deleted_at is null and p.deleted_at is null");
		if ("VISIBLE".equals(status) || "HIDDEN".equals(status)) {
			where.append(" and c.status = ?");
			args.add(status);
		}
		if (postId != null) {
			where.append(" and c.post_id = ?");
			args.add(postId);
		}
		args.add(STAFF_PAGE_SIZE + 1);
		args.add(Math.max(0, page) * STAFF_PAGE_SIZE);
		List<StaffComment> rows = jdbc.query("""
				select c.id, c.post_id, p.title as post_title, c.parent_id, u.role, c.body, c.status, c.created_at, %s as author_name
				from blog_comments c join blog_posts p on p.id = c.post_id join users u on u.id = c.author_id
				""".formatted(AUTHOR_NAME) + where + " order by c.created_at desc, c.id limit ? offset ?",
				(rs, i) -> new StaffComment(rs.getObject("id", UUID.class), rs.getObject("post_id", UUID.class),
						rs.getString("post_title"), rs.getObject("parent_id", UUID.class), rs.getString("author_name"),
						rs.getString("role"), rs.getString("body"), rs.getString("status"),
						rs.getTimestamp("created_at").toInstant()),
				args.toArray());
		boolean more = rows.size() > STAFF_PAGE_SIZE;
		return new StaffCommentPage(more ? rows.subList(0, STAFF_PAGE_SIZE) : rows, more);
	}

	/** Hides a comment from the post page, or shows it again. */
	@Transactional
	public void setHidden(UUID commentId, boolean hidden) {
		require(permissions, Permissions.SITE_NOTICE_EDIT);
		UUID actor = actorId();
		int changed = hidden
				? jdbc.update("""
						update blog_comments set status = 'HIDDEN', hidden_by = ?, hidden_at = now()
						where id = ? and deleted_at is null
						""", actor, commentId)
				: jdbc.update("""
						update blog_comments set status = 'VISIBLE', hidden_by = null, hidden_at = null
						where id = ? and deleted_at is null
						""", commentId);
		if (changed == 0) {
			throw notFound();
		}
		audit.record(hidden ? "BLOG_COMMENT_HIDDEN" : "BLOG_COMMENT_SHOWN", ENTITY, commentId);
	}

	@Transactional
	public void staffDelete(UUID commentId) {
		require(permissions, Permissions.SITE_NOTICE_PUBLISH);
		int changed = jdbc.update("""
				update blog_comments set deleted_at = now(), deleted_by = ? where id = ? and deleted_at is null
				""", actorId(), commentId);
		if (changed == 0) {
			throw notFound();
		}
		audit.record("BLOG_COMMENT_DELETED", ENTITY, commentId);
	}

	// ---- Helpers ----

	private void requirePublished(UUID postId) {
		Boolean ok = jdbc.queryForObject(
				"select exists (select 1 from blog_posts where id = ? and deleted_at is null and status = 'PUBLISHED')", Boolean.class,
				postId);
		if (!Boolean.TRUE.equals(ok)) {
			throw notFound();
		}
	}

	private static UUID callerId() {
		CurrentActor actor = actor();
		return actor == null ? null : actor.userId();
	}

	private record Row(UUID id, UUID parentId, UUID authorId, String authorName, String role, String body, Instant createdAt) {

		Comment toComment(UUID me, List<Comment> replies) {
			return new Comment(id, parentId, authorName, !"STUDENT".equals(role), authorId.equals(me), body, createdAt, replies);
		}

	}

	private static Row row(ResultSet rs, int i) throws SQLException {
		return new Row(rs.getObject("id", UUID.class), rs.getObject("parent_id", UUID.class), rs.getObject("author_id", UUID.class),
				rs.getString("author_name"), rs.getString("role"), rs.getString("body"), rs.getTimestamp("created_at").toInstant());
	}

}
