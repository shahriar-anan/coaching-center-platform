package com.coachingcenter.api.lms.staff;

/**
 * Asks YouTube's public oEmbed for a video (plan section 8: the link check on save). The default reads YouTube over HTTP; tests replace
 * it. A status of {@code -1} means YouTube could not be reached.
 */
public interface LmsYoutubeClient {

	/** The oEmbed answer for a watch link: the HTTP status, and the title when there is one. */
	OEmbed oEmbed(String watchUrl);

	/** Status {@code -1}: no answer (a timeout or a network error). */
	record OEmbed(int status, String title) {
	}

}
