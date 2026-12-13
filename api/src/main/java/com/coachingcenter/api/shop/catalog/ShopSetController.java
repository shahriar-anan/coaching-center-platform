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

import com.coachingcenter.api.shop.catalog.ShopSetService.SetInput;
import com.coachingcenter.api.shop.catalog.ShopSetService.StaffSet;

/** Book sets for the staff screens. The service checks each permission. */
@RestController
public class ShopSetController {

	private final ShopSetService sets;

	public ShopSetController(ShopSetService sets) {
		this.sets = sets;
	}

	@GetMapping("/api/v1/staff/shop/sets")
	public List<StaffSet> list() {
		return sets.list();
	}

	@GetMapping("/api/v1/staff/shop/sets/{id}")
	public StaffSet get(@PathVariable UUID id) {
		return sets.get(id);
	}

	@PostMapping("/api/v1/staff/shop/sets")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffSet create(@RequestBody SetInput body) {
		return sets.create(body);
	}

	@PutMapping("/api/v1/staff/shop/sets/{id}")
	public StaffSet update(@PathVariable UUID id, @RequestBody SetInput body) {
		return sets.update(id, body);
	}

	@PostMapping("/api/v1/staff/shop/sets/{id}/publish")
	public StaffSet publish(@PathVariable UUID id) {
		return sets.publish(id);
	}

	@PostMapping("/api/v1/staff/shop/sets/{id}/hide")
	public StaffSet hide(@PathVariable UUID id) {
		return sets.hide(id);
	}

	@DeleteMapping("/api/v1/staff/shop/sets/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		sets.delete(id);
	}

}
