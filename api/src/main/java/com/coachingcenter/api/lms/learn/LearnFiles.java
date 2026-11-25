package com.coachingcenter.api.lms.learn;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.common.config.AppProperties;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.files.PdfViewCopies;

/**
 * Serves a course PDF the way the student PDFs are served: the smaller viewing copy when one is ready (the original otherwise), shown
 * inline, never cached, and framed only by our own sites. The routine and the item files both go through here.
 */
@Component
public class LearnFiles {

	private final LocalFileStorage storage;

	private final PdfViewCopies viewCopies;

	private final AppProperties appProperties;

	public LearnFiles(LocalFileStorage storage, PdfViewCopies viewCopies, AppProperties appProperties) {
		this.storage = storage;
		this.viewCopies = viewCopies;
		this.appProperties = appProperties;
	}

	/** The PDF with this stored name, or 404 when the file is not on disk. */
	public ResponseEntity<Resource> pdf(String storedName) {
		Path original = storage.resolve(storedName);
		if (!Files.isRegularFile(original)) {
			throw LearnCourseReader.notFound();
		}
		Path pdf = viewCopies.forViewing(original);
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header("X-Pdf-Copy", PdfViewCopies.isCopy(pdf) ? "view" : "original")
			.header(HttpHeaders.CONTENT_DISPOSITION, "inline")
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.header("X-Content-Type-Options", "nosniff")
			.header("Content-Security-Policy", frameAncestors())
			.body(new FileSystemResource(pdf));
	}

	private String frameAncestors() {
		StringBuilder policy = new StringBuilder("frame-ancestors 'self'");
		List<String> origins = appProperties.cors() == null ? null : appProperties.cors().allowedOrigins();
		if (origins != null) {
			for (String origin : origins) {
				if (origin != null && !origin.isBlank()) {
					policy.append(' ').append(origin.trim());
				}
			}
		}
		return policy.toString();
	}

}
