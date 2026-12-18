package com.coachingcenter.api.shop.store;

import java.math.BigDecimal;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.BookBrowse.Filters;
import com.coachingcenter.api.shop.store.StoreViews.BookDetail;
import com.coachingcenter.api.shop.store.StoreViews.BookPage;
import com.coachingcenter.api.shop.store.StoreViews.NamedCount;
import com.coachingcenter.api.shop.store.StoreViews.Related;
import com.coachingcenter.api.shop.store.StoreViews.SetDetail;
import com.coachingcenter.api.shop.store.StoreViews.ShopHome;
import com.coachingcenter.api.shop.store.StoreViews.ShopInfo;
import com.coachingcenter.api.shop.store.StoreViews.Suggestions;
import com.coachingcenter.api.shop.store.StoreViews.WriterPage;

/**
 * The bookstore as visitors see it (contracts 3.1). Reading needs no sign-in; a token, when sent, gives the caller's own price
 * (student price) in every answer. Files carry {@code Cache-Control: public, max-age=3600} (set by {@code ShopFiles}).
 */
@RestController
public class PublicStoreController {

	private final BookBrowse browse;

	private final BookPublicService catalogue;

	private final StorefrontService storefront;

	private final ShopPricing pricing;

	public PublicStoreController(BookBrowse browse, BookPublicService catalogue, StorefrontService storefront,
			ShopPricing pricing) {
		this.browse = browse;
		this.catalogue = catalogue;
		this.storefront = storefront;
		this.pricing = pricing;
	}

	@GetMapping("/api/v1/public/shop/home")
	public ShopHome home() {
		return storefront.home(context());
	}

	@GetMapping("/api/v1/public/shop/banners/{id}/image")
	public ResponseEntity<InputStreamResource> bannerImage(@PathVariable UUID id) {
		return storefront.bannerImage(id);
	}

	@GetMapping("/api/v1/public/shop/books")
	public BookPage books(@RequestParam(required = false) String q, @RequestParam(required = false) List<UUID> category,
			@RequestParam(required = false) List<UUID> tag, @RequestParam(required = false) List<UUID> writer,
			@RequestParam(required = false) List<String> publisher, @RequestParam(required = false) String lang,
			@RequestParam(required = false) BigDecimal min, @RequestParam(required = false) BigDecimal max,
			@RequestParam(required = false) Boolean inStock, @RequestParam(required = false) Boolean sale,
			@RequestParam(required = false) Boolean own, @RequestParam(required = false) String sort,
			@RequestParam(defaultValue = "0") int page) {
		String text = BookBrowse.clean(q);
		String language = lang == null ? null : lang.trim().toUpperCase(Locale.ROOT);
		// A filter may be repeated (any of the values); at most 20 of each are used.
		List<String> publishers = publisher == null ? List.of()
				: publisher.stream().map(BookBrowse::clean).filter(java.util.Objects::nonNull).distinct().limit(MAX_VALUES).toList();
		Filters filters = new Filters(text, first(category), first(tag), first(writer), publishers,
				BookBrowse.isLanguage(language) ? language : null, min, max, Boolean.TRUE.equals(inStock),
				Boolean.TRUE.equals(sale), Boolean.TRUE.equals(own), false);
		return browse.browse(filters, BookBrowse.sortOf(sort, text != null), page, context());
	}

	private static final int MAX_VALUES = 20;

	private static List<UUID> first(List<UUID> values) {
		return values == null ? List.of() : values.stream().filter(java.util.Objects::nonNull).distinct().limit(MAX_VALUES).toList();
	}

	@GetMapping("/api/v1/public/shop/suggest")
	public Suggestions suggest(@RequestParam(required = false) String q) {
		return browse.suggest(q, context());
	}

	@GetMapping("/api/v1/public/shop/books/{id}")
	public BookDetail book(@PathVariable UUID id) {
		return catalogue.book(id, context());
	}

	@GetMapping("/api/v1/public/shop/books/{id}/related")
	public Related related(@PathVariable UUID id) {
		return catalogue.related(id, context());
	}

	@GetMapping("/api/v1/public/shop/books/{id}/cover")
	public ResponseEntity<InputStreamResource> cover(@PathVariable UUID id) {
		return catalogue.cover(id);
	}

	@GetMapping("/api/v1/public/shop/books/{id}/images/{imageId}")
	public ResponseEntity<InputStreamResource> image(@PathVariable UUID id, @PathVariable UUID imageId) {
		return catalogue.image(id, imageId);
	}

	@GetMapping("/api/v1/public/shop/books/{id}/sample")
	public ResponseEntity<InputStreamResource> sample(@PathVariable UUID id) {
		return catalogue.sample(id);
	}

	@GetMapping("/api/v1/public/shop/writers/{id}")
	public WriterPage writer(@PathVariable UUID id) {
		return catalogue.writer(id, context());
	}

	@GetMapping("/api/v1/public/shop/sets/{id}")
	public SetDetail set(@PathVariable UUID id) {
		return catalogue.set(id, context());
	}

	@GetMapping("/api/v1/public/shop/categories")
	public List<NamedCount> categories() {
		return catalogue.categories();
	}

	@GetMapping("/api/v1/public/shop/tags")
	public List<NamedCount> tags() {
		return catalogue.tags();
	}

	@GetMapping("/api/v1/public/shop/info")
	public ShopInfo info() {
		return catalogue.info();
	}

	private ShopPricing.Context context() {
		return pricing.context(ShopSupport.actorIdOrNull());
	}

}
