package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Customers and the COD blocks (contracts 3.5). */
@RestController
public class ShopCustomerController {

	private final ShopCustomers customers;

	private final ShopCodBlocks blocks;

	public ShopCustomerController(ShopCustomers customers, ShopCodBlocks blocks) {
		this.customers = customers;
		this.blocks = blocks;
	}

	@GetMapping("/api/v1/staff/shop/customers")
	public ShopCustomerPage list(@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page) {
		return customers.list(q, page);
	}

	@GetMapping("/api/v1/staff/shop/customers/{userId}")
	public ShopCustomerDetail detail(@PathVariable UUID userId) {
		return customers.detail(userId);
	}

	@GetMapping("/api/v1/staff/shop/cod-blocks")
	public List<ShopCodBlock> listBlocks() {
		return blocks.list();
	}

	@PostMapping("/api/v1/staff/shop/cod-blocks")
	public ShopCodBlock createBlock(@RequestBody ShopCodBlockInput input) {
		return blocks.create(input);
	}

	@DeleteMapping("/api/v1/staff/shop/cod-blocks/{id}")
	public void deleteBlock(@PathVariable UUID id) {
		blocks.delete(id);
	}

}
