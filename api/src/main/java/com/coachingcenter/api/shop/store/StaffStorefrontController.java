package com.coachingcenter.api.shop.store;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.StoreViews.BannerInput;
import com.coachingcenter.api.shop.store.StoreViews.OrderInput;
import com.coachingcenter.api.shop.store.StoreViews.SearchMiss;
import com.coachingcenter.api.shop.store.StoreViews.SectionInput;
import com.coachingcenter.api.shop.store.StoreViews.ShopHome;
import com.coachingcenter.api.shop.store.StoreViews.StaffBanner;
import com.coachingcenter.api.shop.store.StoreViews.StaffSection;

/** The staff storefront: sections, banners, the preview and the searches that found nothing (contracts 3.4). */
@RestController
public class StaffStorefrontController {

	private final StaffStorefrontService staff;

	private final StorefrontService storefront;

	private final ShopPricing pricing;

	private final ShopAccess access;

	private final Clock clock;

	public StaffStorefrontController(StaffStorefrontService staff, StorefrontService storefront, ShopPricing pricing,
			ShopAccess access, Clock clock) {
		this.staff = staff;
		this.storefront = storefront;
		this.pricing = pricing;
		this.access = access;
		this.clock = clock;
	}

	@GetMapping("/api/v1/staff/shop/sections")
	public List<StaffSection> sections() {
		access.require(Permissions.SHOP_VIEW);
		return staff.sections();
	}

	@PostMapping("/api/v1/staff/shop/sections")
	@ResponseStatus(HttpStatus.CREATED)
	public StaffSection createSection(@RequestBody SectionInput input) {
		access.require(Permissions.SHOP_EDIT);
		return staff.createSection(input);
	}

	@PutMapping("/api/v1/staff/shop/sections/{id}")
	public StaffSection updateSection(@PathVariable UUID id, @RequestBody SectionInput input) {
		access.require(Permissions.SHOP_EDIT);
		return staff.updateSection(id, input);
	}

	@DeleteMapping("/api/v1/staff/shop/sections/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteSection(@PathVariable UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		staff.deleteSection(id);
	}

	@PostMapping("/api/v1/staff/shop/sections/order")
	public List<StaffSection> orderSections(@RequestBody OrderInput input) {
		access.require(Permissions.SHOP_EDIT);
		return staff.orderSections(input);
	}

	@GetMapping("/api/v1/staff/shop/banners")
	public List<StaffBanner> banners() {
		access.require(Permissions.SHOP_VIEW);
		return staff.banners();
	}

	@PostMapping(value = "/api/v1/staff/shop/banners", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	public StaffBanner createBanner(@RequestPart("data") BannerInput data,
			@RequestPart(value = "image", required = false) MultipartFile image) {
		access.require(Permissions.SHOP_EDIT);
		return staff.createBanner(data, image);
	}

	@PutMapping(value = "/api/v1/staff/shop/banners/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public StaffBanner updateBanner(@PathVariable UUID id, @RequestPart("data") BannerInput data,
			@RequestPart(value = "image", required = false) MultipartFile image) {
		access.require(Permissions.SHOP_EDIT);
		return staff.updateBanner(id, data, image);
	}

	@DeleteMapping("/api/v1/staff/shop/banners/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void deleteBanner(@PathVariable UUID id) {
		access.require(Permissions.SHOP_PUBLISH);
		staff.deleteBanner(id);
	}

	@PostMapping("/api/v1/staff/shop/banners/order")
	public List<StaffBanner> orderBanners(@RequestBody OrderInput input) {
		access.require(Permissions.SHOP_EDIT);
		return staff.orderBanners(input);
	}

	@GetMapping("/api/v1/staff/shop/banners/{id}/image")
	public ResponseEntity<InputStreamResource> bannerImage(@PathVariable UUID id) {
		access.require(Permissions.SHOP_VIEW);
		return staff.bannerImage(id);
	}

	/** The home as it would show on the day given (today when none): sections and banners that are not visible yet included. */
	@GetMapping("/api/v1/staff/shop/storefront/preview")
	public ShopHome preview(@RequestParam(required = false) String at) {
		access.require(Permissions.SHOP_VIEW);
		LocalDate day = StoreDays.parse(at, "at");
		return storefront.preview(day == null ? StoreDays.today(clock) : day,
				pricing.context(ShopSupport.actorIdOrNull()));
	}

	@GetMapping("/api/v1/staff/shop/search-misses")
	public List<SearchMiss> misses() {
		access.require(Permissions.SHOP_VIEW);
		return staff.misses();
	}

	@DeleteMapping("/api/v1/staff/shop/search-misses/{query}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void dismissMiss(@PathVariable String query) {
		access.require(Permissions.SHOP_EDIT);
		staff.dismissMiss(query);
	}

}
