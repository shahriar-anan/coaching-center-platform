package com.coachingcenter.api.shop.engage;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Back-in-stock alerts of the signed-in student (the default rule for {@code /api/v1/shop/**}). */
@RestController
public class ShopStockAlertController {

	private final ShopStockAlertService alerts;

	public ShopStockAlertController(ShopStockAlertService alerts) {
		this.alerts = alerts;
	}

	@GetMapping("/api/v1/shop/stock-alerts/ids")
	public List<String> ids() {
		return alerts.waitingIds();
	}

	@PutMapping("/api/v1/shop/stock-alerts/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void put(@PathVariable UUID bookId) {
		alerts.put(bookId);
	}

	@DeleteMapping("/api/v1/shop/stock-alerts/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void remove(@PathVariable UUID bookId) {
		alerts.remove(bookId);
	}

}
