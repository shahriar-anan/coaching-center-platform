package com.coachingcenter.api.site;

import java.sql.Timestamp;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.ObjectMapper;

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.error.FieldErrorDetail;

/**
 * The "What are you preparing for?" choices on the homepage (docs/client-ui-dec/PLAN.md, section C). The whole document is one
 * JSON value in site_settings, under {@link #KEY}. No row means the homepage shows its built-in text. Saving replaces the whole
 * document after it is checked; the links to exam and course categories must name categories that exist.
 */
@Service
public class PrepTracksService {

	static final String KEY = "homepage.prep_tracks";

	static final List<String> ICONS = List.of("gavel", "scale", "landmark", "book-open", "graduation-cap", "briefcase",
			"file-text", "shield-check");

	static final List<String> EXAM_TYPES = List.of("MCQ", "WRITTEN");

	private static final int MIN_TRACKS = 1;

	private static final int MAX_TRACKS = 4;

	private static final int MAX_BULLETS = 8;

	private final JdbcTemplate jdbc;

	private final ObjectMapper json;

	private final AuditRecorder audit;

	private final Clock clock;

	public PrepTracksService(JdbcTemplate jdbc, ObjectMapper json, AuditRecorder audit, Clock clock) {
		this.jdbc = jdbc;
		this.json = json;
		this.audit = audit;
		this.clock = clock;
	}

	/** The saved document, or null when none is saved (the homepage then shows its built-in text). */
	public PrepTracks current() {
		List<String> rows = jdbc.queryForList("SELECT value FROM site_settings WHERE setting_key = ?", String.class, KEY);
		return rows.isEmpty() ? null : json.readValue(rows.get(0), PrepTracks.class);
	}

	/** Checks the whole document and replaces the saved one. A refused document changes nothing. */
	@Transactional
	public PrepTracks set(PrepTracks input, UUID actor) {
		PrepTracks clean = clean(input);
		jdbc.update("""
				INSERT INTO site_settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
				ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by,
				updated_at = EXCLUDED.updated_at""", KEY, json.writeValueAsString(clean), actor, Timestamp.from(clock.instant()));
		audit.record("HOMEPAGE_PREP_TRACKS_SET", AuditRecorder.SITE_SETTING_ENTITY, null);
		return clean;
	}

	/** Deletes the saved document, so the homepage shows its built-in text again. Resetting when none is saved changes nothing. */
	@Transactional
	public void reset() {
		int removed = jdbc.update("DELETE FROM site_settings WHERE setting_key = ?", KEY);
		if (removed > 0) {
			audit.record("HOMEPAGE_PREP_TRACKS_RESET", AuditRecorder.SITE_SETTING_ENTITY, null);
		}
	}

	private PrepTracks clean(PrepTracks input) {
		if (input == null) {
			throw invalid("body", "This is required.");
		}
		String titleEn = text(input.titleEn(), "titleEn", 120, true);
		String titleBn = text(input.titleBn(), "titleBn", 120, true);
		String subtitleEn = text(input.subtitleEn(), "subtitleEn", 200, false);
		String subtitleBn = text(input.subtitleBn(), "subtitleBn", 200, false);
		List<Track> source = input.tracks();
		if (source == null || source.size() < MIN_TRACKS || source.size() > MAX_TRACKS) {
			throw invalid("tracks", "Use 1 to 4 tracks.");
		}
		List<Track> tracks = new ArrayList<>();
		for (int i = 0; i < source.size(); i++) {
			tracks.add(cleanTrack(source.get(i), "tracks[" + i + "]"));
		}
		return new PrepTracks(titleEn, titleBn, subtitleEn, subtitleBn, tracks);
	}

	private Track cleanTrack(Track track, String at) {
		if (track == null) {
			throw invalid(at, "This is required.");
		}
		String id = text(track.id(), at + ".id", 64, true);
		try {
			id = UUID.fromString(id).toString();
		}
		catch (IllegalArgumentException exception) {
			throw invalid(at + ".id", "Use a valid id.");
		}
		String icon = text(track.icon(), at + ".icon", 40, true);
		if (!ICONS.contains(icon)) {
			throw invalid(at + ".icon", "Choose one of the icons.");
		}
		return new Track(id, icon,
				text(track.shortEn(), at + ".shortEn", 40, true), text(track.shortBn(), at + ".shortBn", 40, true),
				text(track.tagEn(), at + ".tagEn", 80, false), text(track.tagBn(), at + ".tagBn", 80, false),
				text(track.titleEn(), at + ".titleEn", 120, true), text(track.titleBn(), at + ".titleBn", 120, true),
				text(track.leadEn(), at + ".leadEn", 300, false), text(track.leadBn(), at + ".leadBn", 300, false),
				bullets(track.bulletsEn(), at + ".bulletsEn"), bullets(track.bulletsBn(), at + ".bulletsBn"),
				examLink(track.examLink(), at + ".examLink"), courseLink(track.courseLink(), at + ".courseLink"),
				new PackagesLink(track.packagesLink() != null && track.packagesLink().show()));
	}

	private List<String> bullets(List<String> values, String at) {
		List<String> out = new ArrayList<>();
		if (values == null) {
			return out;
		}
		if (values.size() > MAX_BULLETS) {
			throw invalid(at, "Use at most " + MAX_BULLETS + " points.");
		}
		for (int i = 0; i < values.size(); i++) {
			out.add(text(values.get(i), at + "[" + i + "]", 160, true));
		}
		return out;
	}

	private ExamLink examLink(ExamLink link, String at) {
		if (link == null || !link.show()) {
			return new ExamLink(false, null, null);
		}
		String categoryId = categoryId(link.categoryId(), at + ".categoryId", "live_exam_categories");
		if (categoryId == null) {
			return new ExamLink(true, null, null);
		}
		String type = link.type() == null ? "" : link.type().trim();
		if (!EXAM_TYPES.contains(type)) {
			throw invalid(at + ".type", "Choose MCQ or Written.");
		}
		return new ExamLink(true, categoryId, type);
	}

	private CourseLink courseLink(CourseLink link, String at) {
		if (link == null || !link.show()) {
			return new CourseLink(false, null);
		}
		return new CourseLink(true, categoryId(link.categoryId(), at + ".categoryId", "course_categories"));
	}

	/** A category id that must exist and not be deleted, or null when the link goes to all of them. */
	private String categoryId(String value, String field, String table) {
		String trimmed = value == null ? "" : value.trim();
		if (trimmed.isEmpty()) {
			return null;
		}
		UUID id;
		try {
			id = UUID.fromString(trimmed);
		}
		catch (IllegalArgumentException exception) {
			throw invalid(field, "Choose a category from the list.");
		}
		Boolean exists = jdbc.queryForObject(
				"SELECT EXISTS (SELECT 1 FROM " + table + " WHERE id = ? AND deleted_at IS NULL)", Boolean.class, id);
		if (!Boolean.TRUE.equals(exists)) {
			throw invalid(field, "This category does not exist.");
		}
		return id.toString();
	}

	/** A trimmed text. Blank is an error when required, and an empty text otherwise; longer than {@code max} is an error. */
	private static String text(String value, String field, int max, boolean required) {
		String trimmed = value == null ? "" : value.trim();
		if (trimmed.isEmpty()) {
			if (required) {
				throw invalid(field, "This is required.");
			}
			return "";
		}
		if (trimmed.length() > max) {
			throw invalid(field, "Use at most " + max + " characters.");
		}
		return trimmed;
	}

	private static ApiException invalid(String field, String message) {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.",
				List.of(new FieldErrorDetail(field, message)));
	}

	/** The whole document, as the homepage and the editor read and write it. Lists are never null after a save. */
	public record PrepTracks(String titleEn, String titleBn, String subtitleEn, String subtitleBn, List<Track> tracks) {
	}

	/** One choice: its icon, names, text, the points in each language, and where it leads. */
	public record Track(String id, String icon, String shortEn, String shortBn, String tagEn, String tagBn, String titleEn,
			String titleBn, String leadEn, String leadBn, List<String> bulletsEn, List<String> bulletsBn, ExamLink examLink,
			CourseLink courseLink, PackagesLink packagesLink) {
	}

	/** The exam link: {@code categoryId} null means all exams; {@code type} is MCQ or WRITTEN when a category is set. */
	public record ExamLink(boolean show, String categoryId, String type) {
	}

	/** The course link: {@code categoryId} null means all courses. */
	public record CourseLink(boolean show, String categoryId) {
	}

	/** The packages link. */
	public record PackagesLink(boolean show) {
	}

}
