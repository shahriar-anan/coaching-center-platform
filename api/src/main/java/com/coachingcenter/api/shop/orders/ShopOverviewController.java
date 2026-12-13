package com.coachingcenter.api.shop.orders;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** The staff overview page (contracts 3.5). */
@RestController
public class ShopOverviewController {

	private final ShopOverviews overviews;

	public ShopOverviewController(ShopOverviews overviews) {
		this.overviews = overviews;
	}

	@GetMapping("/api/v1/staff/shop/overview")
	public ShopOverview overview() {
		return overviews.overview();
	}

}
