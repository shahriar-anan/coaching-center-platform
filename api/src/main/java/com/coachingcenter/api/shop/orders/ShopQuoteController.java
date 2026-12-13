package com.coachingcenter.api.shop.orders;

import java.util.List;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopSupport;

/** The cart quote (contracts 3.1). Public: a visitor gets the public prices, a signed-in buyer gets the student price when they qualify. */
@RestController
public class ShopQuoteController {

	private final ShopQuoteService quotes;

	public ShopQuoteController(ShopQuoteService quotes) {
		this.quotes = quotes;
	}

	@PostMapping("/api/v1/public/shop/quote")
	public ShopQuote quote(@RequestBody ShopQuoteRequest request) {
		List<ShopCartItem> items = request == null ? null : request.items();
		return quotes.quote(items, request == null ? null : request.deliveryKind(), ShopSupport.actorIdOrNull());
	}

}
