package com.coachingcenter.api.shop.slips;

import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The courier slips of an offline sale or of online orders, for the print page (contracts 3.7). */
@RestController
public class ShopSlipController {

	private final ShopSlipService slips;

	public ShopSlipController(ShopSlipService slips) {
		this.slips = slips;
	}

	@GetMapping("/api/v1/staff/shop/slips")
	public ShopSlipService.SlipSheet slips(@RequestParam(required = false) UUID sale,
			@RequestParam(required = false) String orders) {
		return slips.sheet(sale, orders);
	}

}
