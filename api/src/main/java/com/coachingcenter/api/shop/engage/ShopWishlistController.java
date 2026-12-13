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

import com.coachingcenter.api.shop.orders.ShopStudent;
import com.coachingcenter.api.shop.store.StoreViews.BookCard;

/** The student's wishlist: students only, staff get 403. */
@RestController
public class ShopWishlistController {

	private final ShopWishlistService wishlist;

	public ShopWishlistController(ShopWishlistService wishlist) {
		this.wishlist = wishlist;
	}

	@GetMapping("/api/v1/shop/wishlist")
	public List<BookCard> list() {
		ShopStudent.id();
		return wishlist.list();
	}

	@GetMapping("/api/v1/shop/wishlist/ids")
	public List<String> ids() {
		ShopStudent.id();
		return wishlist.idList();
	}

	@PutMapping("/api/v1/shop/wishlist/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void add(@PathVariable UUID bookId) {
		ShopStudent.id();
		wishlist.add(bookId);
	}

	@DeleteMapping("/api/v1/shop/wishlist/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void remove(@PathVariable UUID bookId) {
		ShopStudent.id();
		wishlist.remove(bookId);
	}

}
