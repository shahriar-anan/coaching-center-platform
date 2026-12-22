package com.coachingcenter.api.shop.offline;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.coachingcenter.api.shop.ShopReturns;
import com.coachingcenter.api.shop.offline.OfflineSales.CashRow;
import com.coachingcenter.api.shop.offline.OfflineSales.DeletePreview;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflinePrice;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSale;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSaleInput;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineSalePage;
import com.coachingcenter.api.shop.offline.OfflineSales.OfflineVoidInput;
import com.coachingcenter.api.shop.offline.OfflineSales.StaffName;

/**
 * The offline book sales of the staff bookstore: record, list, one sale, void, receipt, CSV, cash summary, price and staff names
 * (docs/staff-library/PLAN.md section 3.3). The shop switch filter already answers 404 for every {@code /api/v1/staff/shop} route when
 * the shop is off. The delete (Master Admin only) comes with a snapshot of the sale.
 */
@RestController
public class OfflineSaleController {

	private final OfflineSaleService service;

	/** Injects the sales service. */
	public OfflineSaleController(OfflineSaleService service) {
		this.service = service;
	}

	/** Records a sale at the counter. */
	@PostMapping("/api/v1/staff/shop/offline-sales")
	public OfflineSale create(@RequestBody OfflineSaleInput input) {
		return service.create(input);
	}

	/** The sales list: the filters, then one page. */
	@GetMapping("/api/v1/staff/shop/offline-sales")
	public OfflineSalePage list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(required = false) String method, @RequestParam(required = false) UUID staff,
			@RequestParam(required = false) String q, @RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
		return service.list(new OfflineSaleService.Filter(from, to, method, staff, q, status), page, size);
	}

	/** The sales that match the list filters, as a CSV file. */
	@GetMapping("/api/v1/staff/shop/offline-sales.csv")
	public ResponseEntity<byte[]> csv(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
			@RequestParam(required = false) String method, @RequestParam(required = false) UUID staff,
			@RequestParam(required = false) String q, @RequestParam(required = false) String status) {
		return ResponseEntity.ok()
			.contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
			.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"offline-sales.csv\"")
			.cacheControl(CacheControl.noStore())
			.body(service.csv(new OfflineSaleService.Filter(from, to, method, staff, q, status)));
	}

	/** The cash taken per day, staff member and payment method, for a range of dates. */
	@GetMapping("/api/v1/staff/shop/offline-sales/cash-summary")
	public List<CashRow> cashSummary(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
			@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
		return service.cashSummary(from, to);
	}

	/** The price a book or set is sold at now, and its stock count. */
	@GetMapping("/api/v1/staff/shop/offline-sales/price")
	public OfflinePrice price(@RequestParam(required = false) UUID bookId, @RequestParam(required = false) UUID setId) {
		return service.price(bookId, setId);
	}

	/** The staff members who can be picked in the staff filter. */
	@GetMapping("/api/v1/staff/shop/offline-sales/staff")
	public List<StaffName> staff() {
		return service.staff();
	}

	/** One sale with its lines. */
	@GetMapping("/api/v1/staff/shop/offline-sales/{id}")
	public OfflineSale detail(@PathVariable UUID id) {
		return service.detail(id);
	}

	/** Voids a sale with a reason; the copies go back to the stock. */
	@PostMapping("/api/v1/staff/shop/offline-sales/{id}/void")
	public OfflineSale voidSale(@PathVariable UUID id, @RequestBody OfflineVoidInput input) {
		return service.voidSale(id, input);
	}

	/** What a delete of the sale would remove: the copies still out. Master Admin only. */
	@GetMapping("/api/v1/staff/shop/offline-sales/{id}/delete-preview")
	public DeletePreview deletePreview(@PathVariable UUID id) {
		return service.deletePreview(id);
	}

	/** Deletes a sale; {@code restock} puts the copies still out back in the stock. Master Admin only. */
	@DeleteMapping("/api/v1/staff/shop/offline-sales/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(@PathVariable UUID id, @RequestParam boolean restock) {
		service.delete(id, restock);
	}

	/** Takes copies back and/or records a refund on a sale. Answers the sale. */
	@PostMapping("/api/v1/staff/shop/offline-sales/{id}/returns")
	public OfflineSale returns(@PathVariable UUID id, @RequestBody ShopReturns.ReturnInput input) {
		return service.returnItems(id, input);
	}

	/** The receipt of a sale as a PDF. */
	@GetMapping("/api/v1/staff/shop/offline-sales/{id}/receipt.pdf")
	public ResponseEntity<byte[]> receipt(@PathVariable UUID id) {
		OfflineSale sale = service.detail(id);
		return pdf(service.receipt(id), "receipt-" + sale.saleCode() + ".pdf");
	}

	private static ResponseEntity<byte[]> pdf(byte[] body, String name) {
		return ResponseEntity.ok()
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + name + "\"")
			.cacheControl(CacheControl.noStore())
			.body(body);
	}

}
