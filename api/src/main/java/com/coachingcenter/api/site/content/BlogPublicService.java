package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.actor;
import static com.coachingcenter.api.site.content.ContentSupport.hash;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.permission.CurrentActor;

/**
 * The blog as visitors see it, and its likes (docs/ui-overhaul/blog-materials-plan.md, sections 3.1 and 3.2). Only published posts
 * that are not deleted are shown; any other post is 404. Anyone can like. A signed-in user's like is tied to the account, a
 * visitor's to a random id the browser keeps. One address may add at most {@value #LIKES_PER_HOUR} likes an hour; past that a like
 * is ignored without an error, so the count stays honest and a script learns nothing.
 */
@Service
public class BlogPublicService {

	static final int LIKES_PER_HOUR = 30;

	static final int PAGE_SIZE = 12;

	private static final Pattern BROWSER_ID = Pattern.compile("[A-Za-z0-9-]{8,64}");

	/** Words per minute for the reading-time estimate. */
	private static final int WORDS_PER_MINUTE = 200;

	private static final String SELECT = """
			select p.id, p.kind, p.language, p.title, p.summary, %s as body, p.youtube_id, p.cover_stored_name, p.pinned,
			       p.published_at, p.updated_at, p.writer_name, p.view_count,
			       (select count(*) from blog_likes l where l.post_id = p.id) as like_count,
			       exists (select 1 from blog_likes l where l.post_id = p.id and l.voter_key in (?, ?)) as liked,
			       case when p.kind = 'ARTICLE' then coalesce(
			           array_length(regexp_split_to_array(nullif(btrim(regexp_replace(coalesce(p.body, ''), '<[^>]*>', ' ', 'g')), ''), '\\s+'), 1),
			           0) end as words
			from blog_posts p
			where p.deleted_at is null and p.status = 'PUBLISHED'
			""";

	private final JdbcTemplate jdbc;

	public BlogPublicService(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** A post in the list: the same as the page without the main content. {@code writerName} is null unless set. */
	public record Card(UUID id, String kind, String language, String title, String summary, String writerName, String youtubeId,
			String coverUrl, boolean pinned, Instant publishedAt, long likeCount, long viewCount, boolean liked, Integer readMinutes) {
	}

	/** The view count after a view is counted. */
	public record ViewState(long viewCount) {
	}

	/** The post page: the card and the main content. */
	public record Post(Card card, String body) {
	}

	public record Page(List<Card> items, boolean hasMore) {
	}

	public record LikeState(boolean liked, long likeCount) {
	}

	/** One page of posts, the pinned ones first and then the newest. {@code kind}, {@code q} and {@code categoryId} may be null. */
	@Transactional(readOnly = true)
	public Page list(String kind, String q, UUID categoryId, int page, String browserId) {
		List<Object> args = new ArrayList<>();
		args.addAll(pair(voterKeys(browserId)));
		StringBuilder where = new StringBuilder();
		if ("ARTICLE".equals(kind) || "VIDEO".equals(kind)) {
			where.append(" and p.kind = ?");
			args.add(kind);
		}
		if (categoryId != null) {
			where.append(" and p.category_id = ?");
			args.add(categoryId);
		}
		if (q != null && !q.isBlank()) {
			where.append(" and (p.title ilike ? or p.summary ilike ?)");
			String like = "%" + q.trim().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
			args.add(like);
			args.add(like);
		}
		args.add(PAGE_SIZE + 1);
		args.add(Math.max(0, page) * PAGE_SIZE);
		List<Card> rows = jdbc.query(SELECT.formatted("null") + where
				+ " order by p.pinned desc, p.published_at desc, p.id limit ? offset ?", BlogPublicService::card, args.toArray());
		boolean more = rows.size() > PAGE_SIZE;
		return new Page(more ? rows.subList(0, PAGE_SIZE) : rows, more);
	}

	@Transactional(readOnly = true)
	public Post get(UUID id, String browserId) {
		List<Post> rows = jdbc.query(SELECT.formatted("p.body") + " and p.id = ?",
				(rs, i) -> new Post(card(rs, i), rs.getString("body")), concat(pair(voterKeys(browserId)), List.of(id)));
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	/** The cover of a published article, or 404. */
	@Transactional(readOnly = true)
	public CoverRef cover(UUID id) {
		List<CoverRef> rows = jdbc.query("""
				select cover_stored_name, cover_content_type, cover_byte_size from blog_posts
				where id = ? and deleted_at is null and status = 'PUBLISHED' and cover_stored_name is not null
				""", (rs, i) -> new CoverRef(rs.getString(1), rs.getString(2), rs.getLong(3)), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	public record CoverRef(String storedName, String contentType, long byteSize) {
	}

	/** Adds the caller's like. Already liked, or past the hourly limit, changes nothing. */
	@Transactional
	public LikeState like(UUID id, String browserId, String address) {
		requirePublished(id);
		List<String> keys = voterKeys(browserId);
		if (keys.isEmpty()) {
			throw validation("X-Browser-Id", "A browser id is needed to like a post.");
		}
		boolean already = Boolean.TRUE.equals(jdbc.queryForObject(
				"select exists (select 1 from blog_likes where post_id = ? and voter_key in (?, ?))", Boolean.class,
				concat(List.of(id), pair(keys))));
		String ipHash = hash(address == null || address.isBlank() ? "unknown" : address);
		Long recent = jdbc.queryForObject(
				"select count(*) from blog_likes where ip_hash = ? and created_at > now() - interval '1 hour'", Long.class, ipHash);
		if (!already && (recent == null || recent < LIKES_PER_HOUR)) {
			jdbc.update("insert into blog_likes (post_id, voter_key, ip_hash) values (?, ?, ?) on conflict do nothing", id,
					keys.get(0), ipHash);
		}
		return state(id, keys);
	}

	/**
	 * Counts one view of a published post. Every open and every play counts; no sign-in and no limit. The stored number is the real
	 * count; the page adds its display offset itself.
	 */
	@Transactional
	public ViewState countView(UUID id) {
		int updated = jdbc.update(
				"update blog_posts set view_count = view_count + 1 where id = ? and status = 'PUBLISHED' and deleted_at is null", id);
		if (updated == 0) {
			throw notFound();
		}
		Long count = jdbc.queryForObject("select view_count from blog_posts where id = ?", Long.class, id);
		return new ViewState(count == null ? 0 : count);
	}

	/** Takes the caller's like back, from the account and from this browser. */
	@Transactional
	public LikeState unlike(UUID id, String browserId) {
		requirePublished(id);
		List<String> keys = voterKeys(browserId);
		if (!keys.isEmpty()) {
			jdbc.update("delete from blog_likes where post_id = ? and voter_key in (?, ?)", concat(List.of(id), pair(keys)));
		}
		return state(id, keys);
	}

	private LikeState state(UUID id, List<String> keys) {
		Long count = jdbc.queryForObject("select count(*) from blog_likes where post_id = ?", Long.class, id);
		boolean liked = !keys.isEmpty() && Boolean.TRUE.equals(jdbc.queryForObject(
				"select exists (select 1 from blog_likes where post_id = ? and voter_key in (?, ?))", Boolean.class,
				concat(List.of(id), pair(keys))));
		return new LikeState(liked, count == null ? 0 : count);
	}

	private void requirePublished(UUID id) {
		Boolean ok = jdbc.queryForObject(
				"select exists (select 1 from blog_posts where id = ? and deleted_at is null and status = 'PUBLISHED')",
				Boolean.class, id);
		if (!Boolean.TRUE.equals(ok)) {
			throw notFound();
		}
	}

	/** Exactly two keys for an {@code in (?, ?)}: a missing second key becomes a value that matches nothing. */
	private static List<String> pair(List<String> keys) {
		return List.of(keys.isEmpty() ? "-" : keys.get(0), keys.size() < 2 ? "-" : keys.get(1));
	}

	private static Object[] concat(List<?> first, List<?> second) {
		List<Object> all = new ArrayList<>(first);
		all.addAll(second);
		return all.toArray();
	}

	/** The keys that stand for the caller: the account first (when signed in), then the browser (when its id is well formed). */
	static List<String> voterKeys(String browserId) {
		List<String> keys = new ArrayList<>();
		CurrentActor actor = actor();
		if (actor != null) {
			keys.add("u:" + actor.userId());
		}
		if (browserId != null && BROWSER_ID.matcher(browserId).matches()) {
			keys.add("b:" + browserId);
		}
		return keys;
	}

	private static Card card(ResultSet rs, int row) throws SQLException {
		UUID id = rs.getObject("id", UUID.class);
		String cover = rs.getString("cover_stored_name") == null ? null
				: "/api/v1/public/blog/posts/" + id + "/cover?v=" + rs.getTimestamp("updated_at").getTime();
		int words = rs.getInt("words");
		Integer minutes = rs.wasNull() ? null : Math.max(1, (int) Math.ceil(words / (double) WORDS_PER_MINUTE));
		var published = rs.getTimestamp("published_at");
		return new Card(id, rs.getString("kind"), rs.getString("language"), rs.getString("title"), rs.getString("summary"),
				rs.getString("writer_name"), rs.getString("youtube_id"), cover, rs.getBoolean("pinned"),
				published == null ? null : published.toInstant(), rs.getLong("like_count"), rs.getLong("view_count"),
				rs.getBoolean("liked"), minutes);
	}

}
