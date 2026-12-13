package com.coachingcenter.api.shop.catalog;

import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.catalog.ShopBookQueries.StaffBookRow;
import com.coachingcenter.api.shop.catalog.ShopStockService.AdjustInput;
import com.coachingcenter.api.shop.catalog.ShopStockService.AlertWaiting;
import com.coachingcenter.api.shop.catalog.ShopStockService.ManualInput;
import com.coachingcenter.api.shop.catalog.ShopStockService.StockMove;

/** Stock for the staff screens. The service checks each permission. */
@RestController
public class ShopStockController {

	private final ShopStockService stock;

	public ShopStockController(ShopStockService stock) {
		this.stock = stock;
	}

	@GetMapping("/api/v1/staff/shop/stock/moves")
	public StaffPage<StockMove> moves(@RequestParam(required = false) UUID bookId, @RequestParam(defaultValue = "0") int page) {
		return stock.moves(bookId, page);
	}

	@PostMapping("/api/v1/staff/shop/stock/adjust")
	public StaffBookRow adjust(@RequestBody AdjustInput body) {
		return stock.adjust(body);
	}

	@PutMapping("/api/v1/staff/shop/stock/{bookId}/manual")
	public StaffBookRow manual(@PathVariable UUID bookId, @RequestBody ManualInput body) {
		return stock.setManual(bookId, body);
	}

	@GetMapping("/api/v1/staff/shop/stock/low")
	public List<StaffBookRow> low() {
		return stock.low();
	}

	@GetMapping("/api/v1/staff/shop/stock/alerts")
	public List<AlertWaiting> alerts() {
		return stock.alerts();
	}

}
