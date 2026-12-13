package com.coachingcenter.api.shop.catalog;

import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBook;
import com.coachingcenter.api.shop.catalog.ShopTaxonomyController.OrderInput;

/** A book's cover, gallery pictures and Look-inside PDF for the staff screens. The service checks each permission. */
@RestController
public class ShopBookFileController {

	private final ShopBookFileService files;

	public ShopBookFileController(ShopBookFileService files) {
		this.files = files;
	}

	@PutMapping(path = "/api/v1/staff/shop/books/{id}/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffBook setCover(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return files.setCover(id, file);
	}

	@DeleteMapping("/api/v1/staff/shop/books/{id}/cover")
	public StaffBook removeCover(@PathVariable UUID id) {
		return files.removeCover(id);
	}

	@GetMapping("/api/v1/staff/shop/books/{id}/cover")
	public ResponseEntity<InputStreamResource> cover(@PathVariable UUID id) {
		return files.cover(id);
	}

	@PostMapping(path = "/api/v1/staff/shop/books/{id}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffBook addImage(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return files.addImage(id, file);
	}

	@DeleteMapping("/api/v1/staff/shop/books/{id}/images/{imageId}")
	public StaffBook removeImage(@PathVariable UUID id, @PathVariable UUID imageId) {
		return files.removeImage(id, imageId);
	}

	@PostMapping("/api/v1/staff/shop/books/{id}/images/order")
	public StaffBook orderImages(@PathVariable UUID id, @RequestBody OrderInput body) {
		return files.orderImages(id, body == null ? null : body.ids());
	}

	@GetMapping("/api/v1/staff/shop/books/{id}/images/{imageId}")
	public ResponseEntity<InputStreamResource> image(@PathVariable UUID id, @PathVariable UUID imageId) {
		return files.image(id, imageId);
	}

	@PutMapping(path = "/api/v1/staff/shop/books/{id}/sample", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffBook setSample(@PathVariable UUID id, @RequestParam("file") MultipartFile file) {
		return files.setSample(id, file);
	}

	@DeleteMapping("/api/v1/staff/shop/books/{id}/sample")
	public StaffBook removeSample(@PathVariable UUID id) {
		return files.removeSample(id);
	}

	@GetMapping("/api/v1/staff/shop/books/{id}/sample")
	public ResponseEntity<InputStreamResource> sample(@PathVariable UUID id) {
		return files.sample(id);
	}

}
