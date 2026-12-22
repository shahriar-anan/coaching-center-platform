package com.coachingcenter.api.site.content;

import static com.coachingcenter.api.site.content.ContentSupport.actorId;
import static com.coachingcenter.api.site.content.ContentSupport.denied;
import static com.coachingcenter.api.site.content.ContentSupport.notFound;
import static com.coachingcenter.api.site.content.ContentSupport.text;
import static com.coachingcenter.api.site.content.ContentSupport.tooLarge;
import static com.coachingcenter.api.site.content.ContentSupport.validation;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.Year;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import javax.imageio.ImageIO;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.PermissionChecker;
import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.files.ExamImageProcessor;
import com.coachingcenter.api.files.LocalFileStorage;

/**
 * Success stories (docs/success-stories/PLAN.md): staff-written stories of former students for the homepage collage and the
 * /success-stories page. SUCCESS_STORY_EDIT (System Admins and the Master Admin) covers everything but deleting, which needs
 * SUCCESS_STORY_DELETE (the Master Admin). A story is published only with a photo and the staff's word that the person agreed.
 */
@Service
public class SuccessStoryService {

	static final String ENTITY = "SUCCESS_STORY";

	static final int MAX_NAME = 120;

	static final int MAX_EXAM = 80;

	static final int MAX_QUOTE = 240;

	static final int MAX_STORY = 4000;

	/** The largest photo the admin may upload; it is re-encoded to two JPEGs. */
	static final long MAX_PHOTO_UPLOAD_BYTES = 8L * 1024 * 1024;

	/** The shortest side a photo may have, so the round crop is not blurred. */
	static final int MIN_PHOTO_SIDE = 240;

	static final int FULL_SIDE = 1200;

	static final int THUMB_SIDE = 320;

	private static final Set<String> PHOTO_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

	private static final Set<String> TRACKS = Set.of("BJS", "BAR", "OTHER");

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final String COLUMNS = """
			id, track, name_bn, name_en, title_bn, title_en, exam_bn, exam_en, result_year, merit_rank, quote_bn, quote_en, story_bn,
			story_en, photo_stored_name, photo_focus_x, photo_focus_y, published, published_at, consent_at, position, created_at,
			updated_at
			""";

	private final JdbcTemplate jdbc;

	private final AuditRecorder audit;

	private final PermissionChecker permissions;

	private final ExamImageProcessor processor;

	private final LocalFileStorage fileStorage;

	public SuccessStoryService(JdbcTemplate jdbc, AuditRecorder audit, PermissionChecker permissions, ExamImageProcessor processor,
			LocalFileStorage fileStorage) {
		this.jdbc = jdbc;
		this.audit = audit;
		this.permissions = permissions;
		this.processor = processor;
		this.fileStorage = fileStorage;
	}

	/** What the editor sends. Bangla name and title are required; once any English is given, the English name and title are too. */
	public record StoryInput(String track, String nameBn, String nameEn, String titleBn, String titleEn, String examBn,
			String examEn, Integer resultYear, Integer meritRank, String quoteBn, String quoteEn, String storyBn, String storyEn,
			Integer focusX, Integer focusY) {
	}

	/** A story as the staff screens show it. The photo URLs need the sign-in token. */
	public record StaffStory(UUID id, String track, String nameBn, String nameEn, String titleBn, String titleEn, String examBn,
			String examEn, Integer resultYear, Integer meritRank, String quoteBn, String quoteEn, String storyBn, String storyEn,
			int focusX, int focusY, String photoUrl, String thumbUrl, boolean published, Instant publishedAt, Instant consentAt,
			int position, Instant createdAt, Instant updatedAt) {
	}

	/** A published story as visitors see it. */
	public record PublicStory(UUID id, String track, String nameBn, String nameEn, String titleBn, String titleEn, String examBn,
			String examEn, Integer resultYear, Integer meritRank, String quoteBn, String quoteEn, String storyBn, String storyEn,
			int focusX, int focusY, String photoUrl, String thumbUrl) {
	}

	public record OrderInput(List<UUID> ids) {
	}

	public record PublishInput(Boolean consent) {
	}

	/** A photo's bytes, ready for {@code FileResponses}. */
	public record OpenPhoto(InputStream body, long byteSize) {
	}

	// --- Public -----------------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public List<PublicStory> publicList() {
		return jdbc.query("select " + COLUMNS + " from success_stories where deleted_at is null and published"
				+ " order by position, created_at", (rs, i) -> {
					StaffStory s = story(rs, "/api/v1/public/success-stories/");
					return new PublicStory(s.id(), s.track(), s.nameBn(), s.nameEn(), s.titleBn(), s.titleEn(), s.examBn(), s.examEn(),
							s.resultYear(), s.meritRank(), s.quoteBn(), s.quoteEn(), s.storyBn(), s.storyEn(), s.focusX(), s.focusY(),
							s.photoUrl(), s.thumbUrl());
				});
	}

	/** The photo of a published story, or a 404. */
	@Transactional(readOnly = true)
	public OpenPhoto publicPhoto(UUID id, String size) {
		return photo(id, size, true);
	}

	// --- Staff ------------------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public List<StaffStory> list() {
		requireEdit();
		return jdbc.query("select " + COLUMNS + " from success_stories where deleted_at is null order by position, created_at",
				(rs, i) -> story(rs, "/api/v1/staff/success-stories/"));
	}

	@Transactional(readOnly = true)
	public StaffStory get(UUID id) {
		requireEdit();
		return find(id);
	}

	@Transactional(readOnly = true)
	public OpenPhoto staffPhoto(UUID id, String size) {
		requireEdit();
		return photo(id, size, false);
	}

	/** A new story starts hidden, at the end of the order. */
	@Transactional
	public StaffStory create(StoryInput input) {
		requireEdit();
		Clean c = clean(input);
		UUID id = UUID.randomUUID();
		UUID actor = actorId();
		Integer last = jdbc.queryForObject("select coalesce(max(position), -1) from success_stories where deleted_at is null",
				Integer.class);
		jdbc.update("""
				insert into success_stories (id, track, name_bn, name_en, title_bn, title_en, exam_bn, exam_en, result_year, merit_rank,
				    quote_bn, quote_en, story_bn, story_en, photo_focus_x, photo_focus_y, position, created_by, updated_by)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
				""", id, c.track(), c.nameBn(), c.nameEn(), c.titleBn(), c.titleEn(), c.examBn(), c.examEn(), c.resultYear(), c.meritRank(), c.quoteBn(),
				c.quoteEn(), c.storyBn(), c.storyEn(), c.focusX(), c.focusY(), (last == null ? -1 : last) + 1, actor, actor);
		audit.record("SUCCESS_STORY_CREATED", ENTITY, id);
		return find(id);
	}

	/** Saves the texts and the photo's focus point. A published story stays published. */
	@Transactional
	public StaffStory update(UUID id, StoryInput input) {
		requireEdit();
		lock(id);
		Clean c = clean(input);
		jdbc.update("""
				update success_stories set track = ?, name_bn = ?, name_en = ?, title_bn = ?, title_en = ?, exam_bn = ?, exam_en = ?,
				    result_year = ?, merit_rank = ?, quote_bn = ?, quote_en = ?, story_bn = ?, story_en = ?, photo_focus_x = ?,
				    photo_focus_y = ?, updated_by = ?, updated_at = now()
				where id = ?
				""", c.track(), c.nameBn(), c.nameEn(), c.titleBn(), c.titleEn(), c.examBn(), c.examEn(), c.resultYear(), c.meritRank(), c.quoteBn(),
				c.quoteEn(), c.storyBn(), c.storyEn(), c.focusX(), c.focusY(), actorId(), id);
		audit.record("SUCCESS_STORY_UPDATED", ENTITY, id);
		return find(id);
	}

	/** Sets or replaces the photo: a full JPEG (longest side 1200) and a thumb (320). The old files go after the commit. */
	@Transactional
	public StaffStory setPhoto(UUID id, MultipartFile file) {
		requireEdit();
		Row row = lock(id);
		if (file == null || file.isEmpty()) {
			throw validation("file", "Choose a photo to upload.");
		}
		if (file.getContentType() == null || !PHOTO_TYPES.contains(file.getContentType())) {
			throw validation("file", "Use a JPEG, PNG or WebP photo.");
		}
		if (file.getSize() > MAX_PHOTO_UPLOAD_BYTES) {
			throw tooLarge();
		}
		byte[] full;
		byte[] thumb;
		try {
			byte[] original = file.getBytes();
			full = processor.process(new ByteArrayInputStream(original), FULL_SIDE).bytes();
			BufferedImage decoded = ImageIO.read(new ByteArrayInputStream(full));
			if (decoded == null) {
				throw validation("file", "This photo could not be read.");
			}
			if (Math.min(decoded.getWidth(), decoded.getHeight()) < MIN_PHOTO_SIDE) {
				throw validation("file", "Use a photo at least " + MIN_PHOTO_SIDE + " pixels on each side.");
			}
			thumb = processor.process(new ByteArrayInputStream(full), THUMB_SIDE).bytes();
		}
		catch (IOException exception) {
			throw validation("file", "This photo could not be read.");
		}
		String fullName = write(full);
		fileStorage.commitReplacement(fullName, row.photo());
		String thumbName = write(thumb);
		fileStorage.commitReplacement(thumbName, row.thumb());
		jdbc.update("""
				update success_stories set photo_stored_name = ?, thumb_stored_name = ?, photo_byte_size = ?, thumb_byte_size = ?,
				    updated_by = ?, updated_at = now()
				where id = ?
				""", fullName, thumbName, (long) full.length, (long) thumb.length, actorId(), id);
		audit.record("SUCCESS_STORY_PHOTO_CHANGED", ENTITY, id);
		return find(id);
	}

	/** Removes the photo. A published story keeps its photo: hide it first. */
	@Transactional
	public StaffStory removePhoto(UUID id) {
		requireEdit();
		Row row = lock(id);
		if (row.published()) {
			throw validation("photo", "A published story needs its photo. Hide it first.");
		}
		if (row.photo() != null) {
			jdbc.update("""
					update success_stories set photo_stored_name = null, thumb_stored_name = null, photo_byte_size = null,
					    thumb_byte_size = null, updated_by = ?, updated_at = now()
					where id = ?
					""", actorId(), id);
			fileStorage.commitReplacement(null, row.photo());
			fileStorage.commitReplacement(null, row.thumb());
			audit.record("SUCCESS_STORY_PHOTO_CHANGED", ENTITY, id);
		}
		return find(id);
	}

	/** Shows the story on the site. It needs a photo and, the first time, the staff's word that the person agreed. */
	@Transactional
	public StaffStory publish(UUID id, PublishInput input) {
		requireEdit();
		Row row = lock(id);
		if (row.photo() == null) {
			throw validation("photo", "Add a photo before publishing.");
		}
		boolean consent = input != null && Boolean.TRUE.equals(input.consent());
		if (row.consentAt() == null && !consent) {
			throw validation("consent", "Confirm that the student agreed to be shown on the site.");
		}
		UUID actor = actorId();
		jdbc.update("""
				update success_stories set published = true, published_at = coalesce(published_at, now()),
				    consent_at = coalesce(consent_at, now()), consent_by = coalesce(consent_by, ?), updated_by = ?, updated_at = now()
				where id = ?
				""", actor, actor, id);
		audit.record("SUCCESS_STORY_PUBLISHED", ENTITY, id);
		return find(id);
	}

	/** Takes the story off the site. It can be published again. */
	@Transactional
	public StaffStory hide(UUID id) {
		requireEdit();
		lock(id);
		jdbc.update("update success_stories set published = false, updated_by = ?, updated_at = now() where id = ?", actorId(), id);
		audit.record("SUCCESS_STORY_HIDDEN", ENTITY, id);
		return find(id);
	}

	/** The new order: every story that is not deleted, each once. */
	@Transactional
	public List<StaffStory> order(OrderInput input) {
		requireEdit();
		List<UUID> ids = input == null || input.ids() == null ? List.of() : input.ids();
		List<UUID> live = jdbc.queryForList("select id from success_stories where deleted_at is null for update", UUID.class);
		if (ids.size() != live.size() || !new HashSet<>(ids).equals(new HashSet<>(live)) || new HashSet<>(ids).size() != ids.size()) {
			throw validation("ids", "Send every story once.");
		}
		UUID actor = actorId();
		for (int at = 0; at < ids.size(); at++) {
			jdbc.update("update success_stories set position = ?, updated_by = ? where id = ?", at, actor, ids.get(at));
		}
		audit.record("SUCCESS_STORY_REORDERED", ENTITY, null);
		return list();
	}

	/** Soft delete, the Master Admin only. Both photo files go after the commit. */
	@Transactional
	public void delete(UUID id) {
		if (!permissions.has(Permissions.SUCCESS_STORY_DELETE)) {
			throw denied();
		}
		Row row = lock(id);
		jdbc.update("update success_stories set deleted_at = now(), published = false, updated_by = ?, updated_at = now() where id = ?",
				actorId(), id);
		if (row.photo() != null) {
			fileStorage.commitReplacement(null, row.photo());
			fileStorage.commitReplacement(null, row.thumb());
		}
		audit.record("SUCCESS_STORY_DELETED", ENTITY, id);
	}

	// ---------------------------------------------------------------------------------------------------------------

	private record Row(boolean published, String photo, String thumb, Instant consentAt) {
	}

	private record Clean(String track, String nameBn, String nameEn, String titleBn, String titleEn, String examBn, String examEn,
			Integer resultYear, Integer meritRank, String quoteBn, String quoteEn, String storyBn, String storyEn, int focusX,
			int focusY) {
	}

	private void requireEdit() {
		if (!permissions.has(Permissions.SUCCESS_STORY_EDIT)) {
			throw denied();
		}
	}

	private Row lock(UUID id) {
		List<Row> rows = jdbc.query("""
				select published, photo_stored_name, thumb_stored_name, consent_at from success_stories
				where id = ? and deleted_at is null for update
				""", (rs, i) -> new Row(rs.getBoolean(1), rs.getString(2), rs.getString(3), instant(rs, "consent_at")), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private StaffStory find(UUID id) {
		List<StaffStory> rows = jdbc.query("select " + COLUMNS + " from success_stories where id = ? and deleted_at is null",
				(rs, i) -> story(rs, "/api/v1/staff/success-stories/"), id);
		if (rows.isEmpty()) {
			throw notFound();
		}
		return rows.get(0);
	}

	private OpenPhoto photo(UUID id, String size, boolean publishedOnly) {
		String column = "thumb".equals(size) ? "thumb_stored_name" : "photo_stored_name";
		String bytes = "thumb".equals(size) ? "thumb_byte_size" : "photo_byte_size";
		List<String[]> found = jdbc.query("select " + column + ", " + bytes + " from success_stories where id = ? and deleted_at is null"
				+ " and " + column + " is not null" + (publishedOnly ? " and published" : ""),
				(rs, i) -> new String[] { rs.getString(1), rs.getString(2) }, id);
		if (found.isEmpty()) {
			throw notFound();
		}
		Path path = fileStorage.resolve(found.get(0)[0]);
		if (!Files.exists(path)) {
			throw notFound();
		}
		try {
			return new OpenPhoto(Files.newInputStream(path), Long.parseLong(found.get(0)[1]));
		}
		catch (IOException exception) {
			throw notFound();
		}
	}

	private String write(byte[] bytes) {
		String name = UUID.randomUUID().toString();
		try {
			Files.createDirectories(fileStorage.rootDirectory());
			Files.write(fileStorage.rootDirectory().resolve(name), bytes);
		}
		catch (IOException exception) {
			throw new IllegalStateException("Could not store the photo.", exception);
		}
		return name;
	}

	private Clean clean(StoryInput input) {
		if (input == null) {
			throw validation("nameBn", "This is required.");
		}
		String track = input.track() == null ? "" : input.track().trim().toUpperCase();
		if (!TRACKS.contains(track)) {
			throw validation("track", "Choose BJS, Bar Council or other.");
		}
		String nameBn = text(input.nameBn(), "nameBn", MAX_NAME, true);
		String titleBn = text(input.titleBn(), "titleBn", MAX_NAME, true);
		String examBn = text(input.examBn(), "examBn", MAX_EXAM, false);
		String quoteBn = text(input.quoteBn(), "quoteBn", MAX_QUOTE, false);
		String storyBn = story(input.storyBn(), "storyBn");
		String examEn = text(input.examEn(), "examEn", MAX_EXAM, false);
		String quoteEn = text(input.quoteEn(), "quoteEn", MAX_QUOTE, false);
		String storyEn = story(input.storyEn(), "storyEn");
		boolean anyEnglish = !blank(input.nameEn()) || !blank(input.titleEn()) || examEn != null || quoteEn != null || storyEn != null;
		String nameEn = text(input.nameEn(), "nameEn", MAX_NAME, anyEnglish);
		String titleEn = text(input.titleEn(), "titleEn", MAX_NAME, anyEnglish);
		Integer year = input.resultYear();
		int maxYear = Year.now(DHAKA).getValue() + 1;
		if (year != null && (year < 1990 || year > maxYear)) {
			throw validation("resultYear", "Use a year from 1990 to " + maxYear + ".");
		}
		Integer rank = input.meritRank();
		if (rank != null && (rank < 1 || rank > 99999)) {
			throw validation("meritRank", "Use a number from 1 to 99999.");
		}
		int focusX = input.focusX() == null ? 50 : input.focusX();
		int focusY = input.focusY() == null ? 30 : input.focusY();
		if (focusX < 0 || focusX > 100) {
			throw validation("focusX", "Use a number from 0 to 100.");
		}
		if (focusY < 0 || focusY > 100) {
			throw validation("focusY", "Use a number from 0 to 100.");
		}
		return new Clean(track, nameBn, nameEn, titleBn, titleEn, examBn, examEn, year, rank, quoteBn, quoteEn, storyBn, storyEn,
				focusX, focusY);
	}

	/** Plain text: control characters other than line breaks are dropped, and three or more blank lines become one. */
	private static String story(String value, String field) {
		if (value == null) {
			return null;
		}
		String cleaned = value.replace("\r\n", "\n").replaceAll("[\\p{Cntrl}&&[^\n]]", "").replaceAll("\n{3,}", "\n\n").trim();
		return text(cleaned, field, MAX_STORY, false);
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	private static StaffStory story(ResultSet rs, String base) throws SQLException {
		UUID id = rs.getObject("id", UUID.class);
		String photo = null;
		String thumb = null;
		if (rs.getString("photo_stored_name") != null) {
			String version = "?v=" + rs.getTimestamp("updated_at").getTime();
			photo = base + id + "/photo" + version;
			thumb = base + id + "/photo" + version + "&size=thumb";
		}
		return new StaffStory(id, rs.getString("track"), rs.getString("name_bn"), rs.getString("name_en"), rs.getString("title_bn"),
				rs.getString("title_en"), rs.getString("exam_bn"), rs.getString("exam_en"), integer(rs, "result_year"),
				integer(rs, "merit_rank"), rs.getString("quote_bn"), rs.getString("quote_en"), rs.getString("story_bn"),
				rs.getString("story_en"), rs.getInt("photo_focus_x"), rs.getInt("photo_focus_y"), photo, thumb,
				rs.getBoolean("published"), instant(rs, "published_at"), instant(rs, "consent_at"), rs.getInt("position"),
				instant(rs, "created_at"), instant(rs, "updated_at"));
	}

	private static Integer integer(ResultSet rs, String column) throws SQLException {
		int value = rs.getInt(column);
		return rs.wasNull() ? null : value;
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		var value = rs.getTimestamp(column);
		return value == null ? null : value.toInstant();
	}

}
