package com.coachingcenter.api.shop.orders;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopReturns;

/** The staff order list, one order, its steps, the bulk steps, the printouts and the CSV (contracts 3.5). */
@RestController
public class ShopStaffOrdersController {

	private final ShopStaffOrders orders;

	public ShopStaffOrdersController(ShopStaffOrders orders) {
		this.orders = orders;
	}

	@GetMapping("/api/v1/staff/shop/orders")
	public ShopStaffOrderPage list(@RequestParam(required = false) String status, @RequestParam(required = false) String payment,
			@RequestParam(required = false) String delivery, @RequestParam(required = false) UUID courier,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(required = false) String q, @RequestParam(defaultValue = "0") int page) {
		return orders.list(new ShopStaffOrders.Filter(status, payment, delivery, courier, from, to, q), page);
	}

	@GetMapping("/api/v1/staff/shop/orders/{id}")
	public ShopStaffOrder detail(@PathVariable UUID id) {
		return orders.detail(id);
	}

	@PostMapping("/api/v1/staff/shop/orders/{id}/action")
	public ShopStaffOrder action(@PathVariable UUID id, @RequestBody ShopOrderAction input) {
		return orders.act(id, input);
	}

	@PostMapping("/api/v1/staff/shop/orders/{id}/returns")
	public ShopStaffOrder returns(@PathVariable UUID id, @RequestBody ShopReturns.ReturnInput input) {
		return orders.returnItems(id, input);
	}

	@PostMapping("/api/v1/staff/shop/orders/{id}/reverse-payment")
	public ShopStaffOrder reversePayment(@PathVariable UUID id, @RequestBody ShopReversePayment input) {
		return orders.reversePayment(id, input);
	}

	@GetMapping("/api/v1/staff/shop/orders/{id}/delete-preview")
	public ShopOrderDeletePreview deletePreview(@PathVariable UUID id) {
		return orders.deletePreview(id);
	}

	@DeleteMapping("/api/v1/staff/shop/orders/{id}")
	public ResponseEntity<Void> delete(@PathVariable UUID id, @RequestParam(defaultValue = "true") boolean restock) {
		orders.delete(id, restock);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/api/v1/staff/shop/orders/bulk")
	public ShopBulkResult bulk(@RequestBody ShopBulkOrderAction input) {
		return orders.bulk(input);
	}

	@GetMapping("/api/v1/staff/shop/orders/{id}/invoice.pdf")
	public ResponseEntity<byte[]> invoice(@PathVariable UUID id) {
		return pdf(orders.invoice(id), "invoice-" + id + ".pdf");
	}

	@GetMapping("/api/v1/staff/shop/orders/{id}/slip.pdf")
	public ResponseEntity<byte[]> slip(@PathVariable UUID id) {
		return pdf(orders.slip(id), "slip-" + id + ".pdf");
	}

	@GetMapping("/api/v1/staff/shop/orders/print.pdf")
	public ResponseEntity<byte[]> print(@RequestParam List<UUID> ids, @RequestParam String kind) {
		return pdf(orders.print(ids, kind), "orders-" + kind.toLowerCase(java.util.Locale.ROOT) + ".pdf");
	}

	@GetMapping("/api/v1/staff/shop/orders.csv")
	public ResponseEntity<byte[]> csv(@RequestParam(required = false) String status, @RequestParam(required = false) String payment,
			@RequestParam(required = false) String delivery, @RequestParam(required = false) UUID courier,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(required = false) String q) {
		return ResponseEntity.ok()
			.contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8))
			.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"orders.csv\"")
			.cacheControl(CacheControl.noStore())
			.body(orders.csv(new ShopStaffOrders.Filter(status, payment, delivery, courier, from, to, q)));
	}

	private static ResponseEntity<byte[]> pdf(byte[] body, String name) {
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + name + "\"")
			.cacheControl(CacheControl.noStore())
			.body(body);
	}

}
