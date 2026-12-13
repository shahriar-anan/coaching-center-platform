package com.coachingcenter.api.shop.orders;

import static com.coachingcenter.api.shop.orders.ShopPdfPen.DIVIDER;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.GREEN;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.GREY;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.INK;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.LEFT;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.RIGHT;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Component;

/**
 * The receipt of a bookstore order: what was paid, the items, the totals and what is still due. Bangla titles and names print, as the
 * font is embedded.
 */
@Component
public class ShopReceiptPdf {

	private static final int MAX_PAYMENTS = 5;

	/** The receipt as a one-page PDF. */
	public byte[] render(ShopMyOrder order, List<ShopPaidPayment> payments) {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font = ShopPdfPen.font(document);
			PDImageXObject logo = ShopPdfPen.logo(document);
			document.getDocumentInformation().setTitle(order.orderNo());
			PDPage page = new PDPage(PDRectangle.A4);
			document.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(document, page)) {
				ShopPdfPen pen = new ShopPdfPen(content, font);
				float top = ShopPdfPen.header(pen, logo, "PAYMENT RECEIPT", order.orderNo(), ShopPdfPen.date(order.createdAt()));
				top = billedTo(pen, order, top);
				top = ShopPdfPen.items(pen, order.lines(), top, 15);
				top = totals(pen, order, top);
				payments(pen, payments, top);
				footer(pen);
			}
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException exception) {
			throw new UncheckedIOException(exception);
		}
	}

	private static float billedTo(ShopPdfPen pen, ShopMyOrder order, float top) throws IOException {
		pen.show(LEFT, top, 8.5f, GREY, "BILLED TO");
		ShopAddress address = order.address();
		float line = top + 16;
		if (address != null) {
			pen.show(LEFT, line, 12, INK, ShopPdfPen.text(address.recipientName()));
			line += 15;
			pen.show(LEFT, line, 9.5f, INK, ShopPdfPen.text(address.addressLine() + ", " + address.area() + ", " + address.district()));
			line += 14;
			pen.show(LEFT, line, 9.5f, INK, "Phone: " + ShopPdfPen.text(address.phone()));
			line += 14;
		}
		return line + 10;
	}

	private static float totals(ShopPdfPen pen, ShopMyOrder order, float top) throws IOException {
		float y = top;
		y = ShopPdfPen.total(pen, y, "Subtotal", ShopPdfPen.money(order.subtotal()), 10, INK);
		y = ShopPdfPen.total(pen, y, "Delivery",
				order.deliveryFee() == null || order.deliveryFee().signum() == 0 ? "Free" : ShopPdfPen.money(order.deliveryFee()), 10, INK);
		y = ShopPdfPen.total(pen, y, "Total", ShopPdfPen.money(order.total()), 11, INK);
		y = ShopPdfPen.total(pen, y, "Paid so far", ShopPdfPen.money(order.paid()), 11, GREEN);
		y = ShopPdfPen.total(pen, y, "Due on delivery or at pickup", ShopPdfPen.money(order.due()), 10, INK);
		return y + 8;
	}

	private static void payments(ShopPdfPen pen, List<ShopPaidPayment> payments, float top) throws IOException {
		pen.show(LEFT, top + 9, 8.5f, GREY, "PAYMENTS");
		pen.rule(LEFT, RIGHT, top + 16, DIVIDER, 0.8f);
		float y = top + 26;
		if (payments.isEmpty()) {
			pen.show(LEFT + 8, y + 11, 9.5f, GREY, "No payment yet.");
			return;
		}
		int shown = 0;
		for (ShopPaidPayment payment : payments) {
			if (shown == MAX_PAYMENTS) {
				break;
			}
			String date = payment.paidAt() == null ? "-" : ShopPdfPen.date(payment.paidAt());
			pen.show(LEFT + 8, y + 11, 9.5f, INK, purposeLabel(payment.purpose()) + "  (" + date + ")");
			pen.show(300, y + 11, 9, GREY, "Ref " + ShopPdfPen.text(payment.tranId()));
			pen.showRight(RIGHT - 8, y + 11, 9.5f, INK, ShopPdfPen.money(payment.amount()));
			y += 17;
			shown++;
		}
	}

	private static void footer(ShopPdfPen pen) throws IOException {
		pen.centre(744, 8.5f, GREY, "This is a computer-generated receipt. No signature is required.");
		pen.rule(LEFT, RIGHT, 758, DIVIDER, 0.8f);
		pen.centre(778, 11, INK, "Thank you for choosing " + ShopPdfPen.COMPANY_NAME + "!");
		pen.centre(794, 8.5f, GREY, "For support, email " + ShopPdfPen.COMPANY_EMAIL + " or call " + ShopPdfPen.COMPANY_PHONE + ".");
	}

	static String purposeLabel(String purpose) {
		return "DELIVERY_FEE".equals(purpose) ? "Delivery charge (advance)" : "Book payment";
	}

}
