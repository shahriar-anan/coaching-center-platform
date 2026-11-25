package com.coachingcenter.api.lms.staff;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

/**
 * The link check the course editor runs on a class's YouTube link (contracts section 3; plan section 8). A link is watch, youtu.be,
 * embed, live or shorts. The answer says whether the video can be shown in the course, with its title and thumbnail.
 */
@Service
public class LmsYoutubeService {

	private static final Pattern LINK = Pattern.compile(
			"(?:youtu\\.be/|youtube(?:-nocookie)?\\.com/(?:watch\\?(?:.*&)?v=|embed/|live/|shorts/))([A-Za-z0-9_-]{11})");

	private final LmsYoutubeClient youtube;

	public LmsYoutubeService(LmsYoutubeClient youtube) {
		this.youtube = youtube;
	}

	public YoutubeCheck check(String url) {
		Matcher match = url == null ? null : LINK.matcher(url.trim());
		if (match == null || !match.find()) {
			return new YoutubeCheck(false, null, null, null, "NOT_A_LINK");
		}
		String videoId = match.group(1);
		String watch = "https://www.youtube.com/watch?v=" + videoId;
		LmsYoutubeClient.OEmbed answer = youtube.oEmbed(watch);
		return switch (answer.status()) {
			case 200 -> new YoutubeCheck(true, videoId, answer.title(), thumbnail(videoId), null);
			case 401, 403 -> new YoutubeCheck(false, videoId, null, null, "EMBED_OFF");
			case 404 -> new YoutubeCheck(false, videoId, null, null, "NOT_FOUND");
			// No answer from YouTube: the course cannot confirm the video now. The reason stays null, so the editor says to try again.
			default -> new YoutubeCheck(false, videoId, null, null, null);
		};
	}

	/** The thumbnail YouTube publishes for a video. */
	static String thumbnail(String videoId) {
		return "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg";
	}

	/** The check as the editor reads it (types.ts {@code LmsYoutubeCheck}). */
	public record YoutubeCheck(boolean ok, String videoId, String title, String thumbnailUrl, String reason) {
	}

}
