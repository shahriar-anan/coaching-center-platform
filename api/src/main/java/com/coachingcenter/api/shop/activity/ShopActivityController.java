package com.coachingcenter.api.shop.activity;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.activity.ShopActivities.ActivityPage;
import com.coachingcenter.api.shop.activity.ShopActivities.BookFacts;
import com.coachingcenter.api.shop.activity.ShopActivities.StaffName;

/**
 * The library activity page and the book facts of the book editor (docs/staff-library/PLAN.md section 4.4). The shop switch filter already
 * answers 404 for every {@code /api/v1/staff/shop} route when the shop is off.
 */
@RestController
public class ShopActivityController {

	private final ShopActivityService service;

	/** Injects the activity service. */
	public ShopActivityController(ShopActivityService service) {
		this.service = service;
	}

	/** The bookstore changes, newest first: the date range, the staff member and the item type, then one page. */
	@GetMapping("/api/v1/staff/shop/activity")
	public ActivityPage list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(required = false) UUID staff, @RequestParam(required = false) String type,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
		return service.list(from, to, staff, type, page, size);
	}

	/** The active Master and System Admins, for the staff filter. */
	@GetMapping("/api/v1/staff/shop/activity/staff")
	public List<StaffName> staff() {
		return service.staff();
	}

	/** The last bookstore change of a book and the copies sold of it, online and offline. */
	@GetMapping("/api/v1/staff/shop/books/{id}/facts")
	public BookFacts facts(@PathVariable UUID id) {
		return service.bookFacts(id);
	}

}
