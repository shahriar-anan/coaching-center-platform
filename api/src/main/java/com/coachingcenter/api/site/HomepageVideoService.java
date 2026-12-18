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

import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.staff.LmsYoutubeService;

import tools.jackson.databind.ObjectMapper;

/**
 * The homepage videos: the YouTube videos the Master Admin picks, shown in order as a swipeable row in the homepage hero. They
 * are kept in site_settings as one JSON list (video id and the title YouTube gave it). Adding a video checks the link the same
 * way the course editor does, so only a video that can be embedded is saved. With none, the hero shows the next exam instead.
 * The older single video (two rows) is read as a list of one until the list is first saved.
 */
@Service
public class HomepageVideoService {

	static final String VIDEO_LIST = "homepage_videos";

	static final String VIDEO_ID = "homepage_video_id";

	static final String VIDEO_TITLE = "homepage_video_title";

	/** The most videos the hero will hold. */
	static final int MAX_VIDEOS = 8;

	private final JdbcTemplate jdbc;

	private final LmsYoutubeService youtube;

	private final AuditRecorder audit;

	private final Clock clock;

	private final ObjectMapper json;

	public HomepageVideoService(JdbcTemplate jdbc, LmsYoutubeService youtube, AuditRecorder audit, Clock clock,
			ObjectMapper json) {
		this.jdbc = jdbc;
		this.youtube = youtube;
		this.audit = audit;
		this.clock = clock;
		this.json = json;
	}

	/** The videos in show order; empty when none is set. */
	public HomepageVideos current() {
		String list = read(VIDEO_LIST);
		if (list != null) {
			return new HomepageVideos(json.readValue(list, HomepageVideos.class).videos());
		}
		String legacy = read(VIDEO_ID);
		if (legacy == null) {
			return new HomepageVideos(List.of());
		}
		String title = read(VIDEO_TITLE);
		return new HomepageVideos(List.of(new HomepageVideo(legacy, title == null || title.isBlank() ? null : title)));
	}

	/**
	 * Checks the link with YouTube and adds the video at the end. A link that is not a YouTube link, a video that cannot be
	 * embedded or is not found, or no answer from YouTube is refused with the checker's reason, and nothing changes. A video
	 * already in the list stays where it is. The ninth video is refused.
	 */
	@Transactional
	public HomepageVideos add(String url, UUID actor) {
		LmsYoutubeService.YoutubeCheck check = youtube.check(url);
		if (!check.ok()) {
			String reason = check.reason() == null ? "UNAVAILABLE" : check.reason();
			throw new ApiException(ErrorCode.INVALID_YOUTUBE_URL, HttpStatus.BAD_REQUEST, reason);
		}
		List<HomepageVideo> videos = new ArrayList<>(current().videos());
		if (videos.stream().anyMatch(video -> video.videoId().equals(check.videoId()))) {
			return current();
		}
		if (videos.size() >= MAX_VIDEOS) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "TOO_MANY");
		}
		videos.add(new HomepageVideo(check.videoId(), check.title() == null || check.title().isBlank() ? null : check.title()));
		save(videos, actor);
		audit.record(AuditRecorder.HOMEPAGE_VIDEO_SET, AuditRecorder.SITE_SETTING_ENTITY, null);
		return current();
	}

	/** Puts the videos in the order given. Ids that are not in the list are ignored, and videos left out keep their place after. */
	@Transactional
	public HomepageVideos reorder(List<String> ids, UUID actor) {
		List<HomepageVideo> videos = current().videos();
		List<HomepageVideo> ordered = new ArrayList<>();
		for (String id : ids == null ? List.<String>of() : ids) {
			videos.stream().filter(video -> video.videoId().equals(id) && !ordered.contains(video)).findFirst().ifPresent(ordered::add);
		}
		videos.stream().filter(video -> !ordered.contains(video)).forEach(ordered::add);
		if (!ordered.equals(videos)) {
			save(ordered, actor);
			audit.record(AuditRecorder.HOMEPAGE_VIDEO_SET, AuditRecorder.SITE_SETTING_ENTITY, null);
		}
		return current();
	}

	/** Takes one video off the homepage. Removing one that is not in the list changes nothing. */
	@Transactional
	public HomepageVideos remove(String videoId, UUID actor) {
		List<HomepageVideo> videos = new ArrayList<>(current().videos());
		if (videos.removeIf(video -> video.videoId().equals(videoId))) {
			save(videos, actor);
			audit.record(AuditRecorder.HOMEPAGE_VIDEO_REMOVE, AuditRecorder.SITE_SETTING_ENTITY, null);
		}
		return current();
	}

	/** Writes the list, and drops the older single-video rows so they cannot come back. */
	private void save(List<HomepageVideo> videos, UUID actor) {
		jdbc.update("DELETE FROM site_settings WHERE setting_key IN (?, ?)", VIDEO_ID, VIDEO_TITLE);
		if (videos.isEmpty()) {
			jdbc.update("DELETE FROM site_settings WHERE setting_key = ?", VIDEO_LIST);
			return;
		}
		jdbc.update("""
				INSERT INTO site_settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
				ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by,
				updated_at = EXCLUDED.updated_at""", VIDEO_LIST, json.writeValueAsString(new HomepageVideos(videos)), actor,
				Timestamp.from(clock.instant()));
	}

	private String read(String key) {
		List<String> rows = jdbc.queryForList("SELECT value FROM site_settings WHERE setting_key = ?", String.class, key);
		return rows.isEmpty() ? null : rows.get(0);
	}

	/** One video: its YouTube id and the title YouTube gave it (null when it gave none). */
	public record HomepageVideo(String videoId, String title) {
	}

	/** The answer for the public page and the admin panel: {@code {"videos": [{"videoId": "...", "title": "..."}]}}. */
	public record HomepageVideos(List<HomepageVideo> videos) {
	}

}
