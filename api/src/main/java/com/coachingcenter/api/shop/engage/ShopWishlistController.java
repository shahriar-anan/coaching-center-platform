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

import com.coachingcenter.api.shop.engage.WishlistCards.BookCard;

/** The student's wishlist (signed-in students only; the default rule for {@code /api/v1/shop/**}). */
@RestController
public class ShopWishlistController {

	private final ShopWishlistService wishlist;

	public ShopWishlistController(ShopWishlistService wishlist) {
		this.wishlist = wishlist;
	}

	@GetMapping("/api/v1/shop/wishlist")
	public List<BookCard> list() {
		return wishlist.list();
	}

	@GetMapping("/api/v1/shop/wishlist/ids")
	public List<String> ids() {
		return wishlist.idList();
	}

	@PutMapping("/api/v1/shop/wishlist/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void add(@PathVariable UUID bookId) {
		wishlist.add(bookId);
	}

	@DeleteMapping("/api/v1/shop/wishlist/{bookId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void remove(@PathVariable UUID bookId) {
		wishlist.remove(bookId);
	}

}
