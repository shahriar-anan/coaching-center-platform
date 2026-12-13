package com.coachingcenter.api.shop.orders;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopSupport;

/** The buyer's orders: the list, one order, its receipt, and the last address (contracts 3.2). Signed-in students only. */
@RestController
public class ShopMyOrdersController {

	private final ShopMyOrderList lists;

	private final ShopOrderViews views;

	private final ShopReceiptPdf receipts;

	public ShopMyOrdersController(ShopMyOrderList lists, ShopOrderViews views, ShopReceiptPdf receipts) {
		this.lists = lists;
		this.views = views;
		this.receipts = receipts;
	}

	@GetMapping("/api/v1/shop/orders")
	public List<ShopMyOrderRow> list() {
		return lists.list(ShopStudent.id());
	}

	@GetMapping("/api/v1/shop/orders/{id}")
	public ShopMyOrder detail(@PathVariable UUID id) {
		return views.detail(ShopStudent.id(), id);
	}

	/** The receipt, only once something was paid; before that the order has no receipt (404). */
	@GetMapping("/api/v1/shop/orders/{id}/receipt.pdf")
	public ResponseEntity<byte[]> receipt(@PathVariable UUID id) {
		UUID userId = ShopStudent.id();
		ShopMyOrder order = views.detail(userId, id);
		if (order.paid().signum() <= 0) {
			throw ShopSupport.notFound();
		}
		byte[] pdf = receipts.render(order, lists.paidPayments(userId, id));
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"receipt-" + order.orderNo() + ".pdf\"")
			.cacheControl(CacheControl.noStore())
			.body(pdf);
	}

	/** The address of the newest order, or 204 when the buyer has none yet. */
	@GetMapping("/api/v1/shop/last-address")
	public ResponseEntity<ShopAddress> lastAddress() {
		Optional<ShopAddress> address = lists.lastAddress(ShopStudent.id());
		return address.map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
	}

}
