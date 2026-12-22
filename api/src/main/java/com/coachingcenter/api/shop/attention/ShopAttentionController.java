package com.coachingcenter.api.shop.attention;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** The sidebar counts of the bookstore (contracts 3.9). */
@RestController
public class ShopAttentionController {

	private final ShopAttentionService attention;

	public ShopAttentionController(ShopAttentionService attention) {
		this.attention = attention;
	}

	@GetMapping("/api/v1/staff/shop/attention")
	public ShopAttentionService.Counts counts() {
		return attention.counts();
	}

}
