package com.coachingcenter.api.shop.store;

import java.math.BigDecimal;
import java.util.Locale;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.BookBrowse.Filters;
import com.coachingcenter.api.shop.store.StoreViews.BookPage;
import com.coachingcenter.api.shop.store.StoreViews.Suggestions;

/**
 * The bookstore as visitors see it (contracts 3.1). Reading needs no sign-in; a token, when sent, gives the caller's own price
 * (student price) in every answer.
 */
@RestController
public class PublicStoreController {

	private final BookBrowse browse;

	private final ShopPricing pricing;

	public PublicStoreController(BookBrowse browse, ShopPricing pricing) {
		this.browse = browse;
		this.pricing = pricing;
	}

	@GetMapping("/api/v1/public/shop/books")
	public BookPage books(@RequestParam(required = false) String q, @RequestParam(required = false) UUID category,
			@RequestParam(required = false) UUID tag, @RequestParam(required = false) UUID writer,
			@RequestParam(required = false) String publisher, @RequestParam(required = false) String lang,
			@RequestParam(required = false) BigDecimal min, @RequestParam(required = false) BigDecimal max,
			@RequestParam(required = false) Boolean inStock, @RequestParam(required = false) Boolean sale,
			@RequestParam(required = false) Boolean own, @RequestParam(required = false) String sort,
			@RequestParam(defaultValue = "0") int page) {
		String text = BookBrowse.clean(q);
		String language = lang == null ? null : lang.trim().toUpperCase(Locale.ROOT);
		Filters filters = new Filters(text, category, tag, writer, BookBrowse.clean(publisher),
				BookBrowse.isLanguage(language) ? language : null, min, max, Boolean.TRUE.equals(inStock),
				Boolean.TRUE.equals(sale), Boolean.TRUE.equals(own), false);
		return browse.browse(filters, BookBrowse.sortOf(sort, text != null), page,
				pricing.context(ShopSupport.actorIdOrNull()));
	}

	@GetMapping("/api/v1/public/shop/suggest")
	public Suggestions suggest(@RequestParam(required = false) String q) {
		return browse.suggest(q, pricing.context(ShopSupport.actorIdOrNull()));
	}

}
