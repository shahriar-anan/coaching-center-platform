package com.coachingcenter.api.lms.money;

import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** The student's course payments and their receipts (contracts section 3). Only the student's own rows are ever read. */
@RestController
public class LmsPaymentController {

	private final LmsPaymentReader payments;

	private final LmsReceiptPdf receiptPdf;

	public LmsPaymentController(LmsPaymentReader payments, LmsReceiptPdf receiptPdf) {
		this.payments = payments;
		this.receiptPdf = receiptPdf;
	}

	@GetMapping("/api/v1/me/lms/payments")
	public List<LmsPaymentView> mine() {
		return payments.ofStudent(LmsOrderController.studentId());
	}

	/** The receipt of one of the student's payments. A voided payment, a refund or another student's payment is 404. */
	@GetMapping(value = "/api/v1/me/lms/payments/{id}/receipt.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
	public ResponseEntity<byte[]> receipt(@PathVariable UUID id) {
		LmsPaymentReader.Receipt receipt = payments.receipt(id, LmsOrderController.studentId());
		String name = receipt.payment().receiptNo() + ".pdf";
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.contentType(MediaType.APPLICATION_PDF)
			.header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString())
			.body(receiptPdf.render(receipt));
	}

}
