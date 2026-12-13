package com.coachingcenter.api.shop.catalog;

import java.nio.charset.StandardCharsets;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.shop.catalog.ShopBookBulkService.BulkInput;
import com.coachingcenter.api.shop.catalog.ShopBookBulkService.Changed;
import com.coachingcenter.api.shop.catalog.ShopBookImportService.Committed;
import com.coachingcenter.api.shop.catalog.ShopBookImportService.Preview;

/** Bulk actions, the CSV export and the CSV import of books. The services check each permission. */
@RestController
public class ShopBookTransferController {

	private final ShopBookBulkService bulk;

	private final ShopBookExportService export;

	private final ShopBookImportService imports;

	public ShopBookTransferController(ShopBookBulkService bulk, ShopBookExportService export, ShopBookImportService imports) {
		this.bulk = bulk;
		this.export = export;
		this.imports = imports;
	}

	@PostMapping("/api/v1/staff/shop/books/bulk")
	public Changed bulk(@RequestBody BulkInput body) {
		return bulk.apply(body);
	}

	@GetMapping("/api/v1/staff/shop/books.csv")
	public ResponseEntity<byte[]> export() {
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename("books.csv").build().toString())
				.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
				.body(export.csv());
	}

	@PostMapping(path = "/api/v1/staff/shop/books/import/preview", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public Preview preview(@RequestParam("file") MultipartFile file) {
		return imports.preview(file);
	}

	@PostMapping("/api/v1/staff/shop/books/import/{token}/commit")
	public Committed commit(@PathVariable String token) {
		return imports.commit(token);
	}

}
