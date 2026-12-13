package com.coachingcenter.api.shop.catalog;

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

import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBook;
import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBookRow;
import com.coachingcenter.api.shop.catalog.ShopBookService.BookInput;

/** Books for the staff screens. The service checks each permission. */
@RestController
public class ShopBookController {

	private final ShopBookService books;

	public ShopBookController(ShopBookService books) {
		this.books = books;
	}

	@GetMapping("/api/v1/staff/shop/books")
	public StaffPage<StaffBookRow> list(@RequestParam(required = false) String q, @RequestParam(required = false) UUID category,
			@RequestParam(required = false) String status, @RequestParam(required = false) String stock,
			@RequestParam(required = false) Boolean sale, @RequestParam(defaultValue = "0") int page) {
		return books.list(q, category, status, stock, sale, page);
	}

	@GetMapping("/api/v1/staff/shop/books/{id}")
	public StaffBook get(@PathVariable UUID id) {
		return books.get(id);
	}

	@PostMapping("/api/v1/staff/shop/books")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffBook create(@RequestBody BookInput body) {
		return books.create(body);
	}

	@PutMapping("/api/v1/staff/shop/books/{id}")
	public StaffBook update(@PathVariable UUID id, @RequestBody BookInput body) {
		return books.update(id, body);
	}

	@PostMapping("/api/v1/staff/shop/books/{id}/publish")
	public StaffBook publish(@PathVariable UUID id) {
		return books.publish(id);
	}

	@PostMapping("/api/v1/staff/shop/books/{id}/hide")
	public StaffBook hide(@PathVariable UUID id) {
		return books.hide(id);
	}

	@DeleteMapping("/api/v1/staff/shop/books/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		books.delete(id);
	}

	@PostMapping("/api/v1/staff/shop/books/{id}/duplicate")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffBook duplicate(@PathVariable UUID id) {
		return books.duplicate(id);
	}

}
