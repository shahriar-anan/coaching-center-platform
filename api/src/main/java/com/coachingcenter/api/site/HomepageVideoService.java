package com.coachingcenter.api.site;

import java.sql.Timestamp;
import java.time.Clock;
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

/**
 * The homepage video: one YouTube video the Master Admin picks, shown in the homepage hero. It is kept in site_settings as two
 * rows, the video id and the title YouTube gave it. Setting it checks the link the same way the course editor does, so only a
 * video that can be embedded is saved.
 */
@Service
public class HomepageVideoService {

	static final String VIDEO_ID = "homepage_video_id";

	static final String VIDEO_TITLE = "homepage_video_title";

	private final JdbcTemplate jdbc;

	private final LmsYoutubeService youtube;

	private final AuditRecorder audit;

	private final Clock clock;

	public HomepageVideoService(JdbcTemplate jdbc, LmsYoutubeService youtube, AuditRecorder audit, Clock clock) {
		this.jdbc = jdbc;
		this.youtube = youtube;
		this.audit = audit;
		this.clock = clock;
	}

	/** The current video, or an empty answer (both fields null) when none is set. */
	public HomepageVideo current() {
		return new HomepageVideo(read(VIDEO_ID), read(VIDEO_TITLE));
	}

	/**
	 * Checks the link with YouTube and saves the video. A link that is not a YouTube link, a video that cannot be embedded or is
	 * not found, or no answer from YouTube is refused with the checker's reason, and nothing changes.
	 */
	@Transactional
	public HomepageVideo set(String url, UUID actor) {
		LmsYoutubeService.YoutubeCheck check = youtube.check(url);
		if (!check.ok()) {
			String reason = check.reason() == null ? "UNAVAILABLE" : check.reason();
			throw new ApiException(ErrorCode.INVALID_YOUTUBE_URL, HttpStatus.BAD_REQUEST, reason);
		}
		write(VIDEO_ID, check.videoId(), actor);
		write(VIDEO_TITLE, check.title() == null ? "" : check.title(), actor);
		audit.record(AuditRecorder.HOMEPAGE_VIDEO_SET, AuditRecorder.SITE_SETTING_ENTITY, null);
		return current();
	}

	/** Takes the video off the homepage; the hero shows the photo again. Removing when none is set changes nothing. */
	@Transactional
	public void remove() {
		int removed = jdbc.update("DELETE FROM site_settings WHERE setting_key IN (?, ?)", VIDEO_ID, VIDEO_TITLE);
		if (removed > 0) {
			audit.record(AuditRecorder.HOMEPAGE_VIDEO_REMOVE, AuditRecorder.SITE_SETTING_ENTITY, null);
		}
	}

	private String read(String key) {
		List<String> rows = jdbc.queryForList("SELECT value FROM site_settings WHERE setting_key = ?", String.class, key);
		return rows.isEmpty() ? null : rows.get(0);
	}

	private void write(String key, String value, UUID actor) {
		jdbc.update("""
				INSERT INTO site_settings (setting_key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
				ON CONFLICT (setting_key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by,
				updated_at = EXCLUDED.updated_at""", key, value, actor, Timestamp.from(clock.instant()));
	}

	/** The answer for both the public page and the admin panel: {@code {"videoId": "...", "title": "..."}}, or both null. */
	public record HomepageVideo(String videoId, String title) {
	}

}
