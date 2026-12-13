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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.catalog.ShopTaxonomyService.Entry;
import com.coachingcenter.api.shop.catalog.ShopTaxonomyService.Kind;
import com.coachingcenter.api.shop.catalog.ShopTaxonomyService.TitleInput;

/** Categories and "useful for" tags for the staff screens. The service checks each permission. */
@RestController
public class ShopTaxonomyController {

	public record OrderInput(List<UUID> ids) {
	}

	private final ShopTaxonomyService taxonomy;

	public ShopTaxonomyController(ShopTaxonomyService taxonomy) {
		this.taxonomy = taxonomy;
	}

	@GetMapping("/api/v1/staff/shop/categories")
	public List<Entry> categories() {
		return taxonomy.list(Kind.CATEGORY);
	}

	@PostMapping("/api/v1/staff/shop/categories")
	@ResponseStatus(HttpStatus.CREATED)
	public Entry createCategory(@RequestBody TitleInput body) {
		return taxonomy.create(Kind.CATEGORY, body);
	}

	@PutMapping("/api/v1/staff/shop/categories/{id}")
	public Entry updateCategory(@PathVariable UUID id, @RequestBody TitleInput body) {
		return taxonomy.update(Kind.CATEGORY, id, body);
	}

	@DeleteMapping("/api/v1/staff/shop/categories/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteCategory(@PathVariable UUID id) {
		taxonomy.delete(Kind.CATEGORY, id);
	}

	@PostMapping("/api/v1/staff/shop/categories/order")
	public List<Entry> orderCategories(@RequestBody OrderInput body) {
		return taxonomy.order(Kind.CATEGORY, body == null ? null : body.ids());
	}

	@GetMapping("/api/v1/staff/shop/tags")
	public List<Entry> tags() {
		return taxonomy.list(Kind.TAG);
	}

	@PostMapping("/api/v1/staff/shop/tags")
	@ResponseStatus(HttpStatus.CREATED)
	public Entry createTag(@RequestBody TitleInput body) {
		return taxonomy.create(Kind.TAG, body);
	}

	@PutMapping("/api/v1/staff/shop/tags/{id}")
	public Entry updateTag(@PathVariable UUID id, @RequestBody TitleInput body) {
		return taxonomy.update(Kind.TAG, id, body);
	}

	@DeleteMapping("/api/v1/staff/shop/tags/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteTag(@PathVariable UUID id) {
		taxonomy.delete(Kind.TAG, id);
	}

	@PostMapping("/api/v1/staff/shop/tags/order")
	public List<Entry> orderTags(@RequestBody OrderInput body) {
		return taxonomy.order(Kind.TAG, body == null ? null : body.ids());
	}

}
