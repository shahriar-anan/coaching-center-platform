package com.coachingcenter.api.shop;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.files.FileResponses;
import com.coachingcenter.api.files.ExamImageStorage;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.files.PdfUploads;
import com.coachingcenter.api.files.PdfViewCopies;

/**
 * The bookstore's files: covers, gallery and banner pictures (re-encoded), and Look-inside PDFs (with a smaller viewing copy).
 * Store inside a transaction: the old file is deleted after the commit, and the new one after a rollback.
 */
@Component
public class ShopFiles {

	public static final long MAX_IMAGE_UPLOAD_BYTES = 8L * 1024 * 1024;

	public static final long MAX_IMAGE_BYTES = 2L * 1024 * 1024;

	public static final long MAX_PDF_BYTES = 30L * 1024 * 1024;

	private static final String PUBLIC_CACHE = "public, max-age=3600";

	private final ExamImageStorage images;

	private final PdfUploads pdfs;

	private final PdfViewCopies viewCopies;

	private final LocalFileStorage files;

	public ShopFiles(ExamImageStorage images, PdfUploads pdfs, PdfViewCopies viewCopies, LocalFileStorage files) {
		this.images = images;
		this.pdfs = pdfs;
		this.viewCopies = viewCopies;
		this.files = files;
	}

	/** Re-encodes and stores a picture. {@code previousStoredName} is deleted after the commit; pass null for a new one. */
	public ExamImageStorage.StoredExamImage storeImage(MultipartFile file, String field, String previousStoredName) {
		if (file == null || file.isEmpty()) {
			throw ShopSupport.validation(field, "Choose an image to upload.");
		}
		if (file.getSize() > MAX_IMAGE_UPLOAD_BYTES) {
			throw ShopSupport.tooLarge();
		}
		ExamImageStorage.StoredExamImage stored = images.store(file);
		files.commitReplacement(stored.storedFileName(), previousStoredName);
		if (stored.byteSize() > MAX_IMAGE_BYTES) {
			throw ShopSupport.tooLarge();
		}
		return stored;
	}

	/** Stores a PDF and asks for its viewing copy. */
	public LocalFileStorage.StoredFile storePdf(MultipartFile file, String previousStoredName) {
		LocalFileStorage.StoredFile stored = pdfs.store(file, MAX_PDF_BYTES);
		files.commitReplacement(stored.storedFileName(), previousStoredName);
		viewCopies.requestAfterCommit(stored.storedFileName());
		return stored;
	}

	/** Deletes a file after the commit. */
	public void remove(String storedName) {
		if (storedName != null) {
			files.commitReplacement(null, storedName);
		}
	}

	/** An image answer. A missing file is 404. */
	public ResponseEntity<InputStreamResource> image(String storedName, String contentType, boolean publicCache) {
		Path path = existing(storedName);
		return FileResponses.inline(open(path), contentType, size(path), "image", publicCache ? PUBLIC_CACHE : "no-store");
	}

	/** A PDF answer: the viewing copy when there is one. */
	public ResponseEntity<InputStreamResource> pdf(String storedName, String fileName, boolean publicCache) {
		Path path = viewCopies.forViewing(existing(storedName));
		return FileResponses.inline(open(path), "application/pdf", size(path), fileName == null ? "book.pdf" : fileName,
				publicCache ? PUBLIC_CACHE : "no-store");
	}

	private Path existing(String storedName) {
		if (storedName == null) {
			throw ShopSupport.notFound();
		}
		Path path = files.resolve(storedName);
		if (!Files.exists(path)) {
			throw ShopSupport.notFound();
		}
		return path;
	}

	private static InputStream open(Path path) {
		try {
			return Files.newInputStream(path);
		}
		catch (IOException exception) {
			throw ShopSupport.notFound();
		}
	}

	private static long size(Path path) {
		try {
			return Files.size(path);
		}
		catch (IOException exception) {
			throw ShopSupport.notFound();
		}
	}

}
