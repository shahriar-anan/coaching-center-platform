package com.coachingcenter.api.lms.staff;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** The default YouTube client: a GET to YouTube's oEmbed with a five-second limit. */
@Component
public class LmsYoutubeHttpClient implements LmsYoutubeClient {

	private static final Duration LIMIT = Duration.ofSeconds(5);

	private final HttpClient http = HttpClient.newBuilder().connectTimeout(LIMIT).build();

	private final ObjectMapper json;

	public LmsYoutubeHttpClient(ObjectMapper json) {
		this.json = json;
	}

	@Override
	public OEmbed oEmbed(String watchUrl) {
		URI uri = URI.create("https://www.youtube.com/oembed?format=json&url="
				+ URLEncoder.encode(watchUrl, StandardCharsets.UTF_8));
		HttpRequest request = HttpRequest.newBuilder(uri).timeout(LIMIT).GET().build();
		try {
			HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() != 200) {
				return new OEmbed(response.statusCode(), null);
			}
			JsonNode body = json.readTree(response.body());
			JsonNode title = body.get("title");
			return new OEmbed(200, title == null ? null : title.asText());
		}
		catch (IOException | RuntimeException exception) {
			// A reply that is not JSON counts as no answer, as a timeout does.
			return new OEmbed(-1, null);
		}
		catch (InterruptedException exception) {
			Thread.currentThread().interrupt();
			return new OEmbed(-1, null);
		}
	}

}
