package com.coachingcenter.api.shop.catalog;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.catalog.ShopWriterService.Writer;
import com.coachingcenter.api.shop.catalog.ShopWriterService.WriterInput;

/** Writers and publisher suggestions for the staff screens. The service checks each permission. */
@RestController
public class ShopWriterController {

	private final ShopWriterService writers;

	public ShopWriterController(ShopWriterService writers) {
		this.writers = writers;
	}

	@GetMapping("/api/v1/staff/shop/writers")
	public List<Writer> list(@RequestParam(required = false) String q) {
		return writers.list(q);
	}

	@PostMapping("/api/v1/staff/shop/writers")
	@ResponseStatus(HttpStatus.CREATED)
	public Writer create(@RequestBody WriterInput body) {
		return writers.create(body);
	}

	@PutMapping("/api/v1/staff/shop/writers/{id}")
	public Writer update(@PathVariable UUID id, @RequestBody WriterInput body) {
		return writers.update(id, body);
	}

	@DeleteMapping("/api/v1/staff/shop/writers/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		writers.delete(id);
	}

	@GetMapping("/api/v1/staff/shop/publishers")
	public List<String> publishers(@RequestParam(required = false) String q) {
		return writers.publishers(q);
	}

}
