package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** The courier list and its changes (contracts 3.5). */
@RestController
public class ShopCourierController {

	private final ShopCouriers couriers;

	public ShopCourierController(ShopCouriers couriers) {
		this.couriers = couriers;
	}

	@GetMapping("/api/v1/staff/shop/couriers")
	public List<ShopCourier> list() {
		return couriers.list();
	}

	@PostMapping("/api/v1/staff/shop/couriers")
	public ShopCourier create(@RequestBody ShopCourierInput input) {
		return couriers.create(input);
	}

	@PutMapping("/api/v1/staff/shop/couriers/{id}")
	public ShopCourier update(@PathVariable UUID id, @RequestBody ShopCourierInput input) {
		return couriers.update(id, input);
	}

	@DeleteMapping("/api/v1/staff/shop/couriers/{id}")
	public void delete(@PathVariable UUID id) {
		couriers.delete(id);
	}

}
