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

import com.coachingcenter.api.shop.catalog.ShopDiscountService.Discount;
import com.coachingcenter.api.shop.catalog.ShopDiscountService.DiscountInput;

/** Discount campaigns for the staff screens. The service checks each permission (MONEY for every change). */
@RestController
public class ShopDiscountController {

	private final ShopDiscountService discounts;

	public ShopDiscountController(ShopDiscountService discounts) {
		this.discounts = discounts;
	}

	@GetMapping("/api/v1/staff/shop/discounts")
	public List<Discount> list() {
		return discounts.list();
	}

	@PostMapping("/api/v1/staff/shop/discounts")
	@ResponseStatus(HttpStatus.CREATED)
	public Discount create(@RequestBody DiscountInput body) {
		return discounts.create(body);
	}

	@PutMapping("/api/v1/staff/shop/discounts/{id}")
	public Discount update(@PathVariable UUID id, @RequestBody DiscountInput body) {
		return discounts.update(id, body);
	}

	@DeleteMapping("/api/v1/staff/shop/discounts/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id) {
		discounts.delete(id);
	}

}
