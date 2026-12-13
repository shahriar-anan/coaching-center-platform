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
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.shop.ShopSettings;

/**
 * The staff's printouts: the invoice (one A4 page an order) and the courier slip (A6 blocks, four to an A4 page, with a cut line between
 * them). Both are built from the staff view of the order, so they show what the staff see.
 */
@Component
public class ShopOrderPdfs {

	/** A6 in points, as a quarter of an A4 sheet. */
	private static final float SLIP_WIDTH = PDRectangle.A4.getWidth() / 2;

	private static final float SLIP_HEIGHT = PDRectangle.A4.getHeight() / 2;

	private static final int MAX_INVOICE_ROWS = 25;

	/** One A4 invoice page per order. */
	public byte[] invoices(List<ShopStaffOrder> orders, ShopSettings.Values settings) {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font = ShopPdfPen.font(document);
			PDImageXObject logo = ShopPdfPen.logo(document);
			for (ShopStaffOrder order : orders) {
				PDPage page = new PDPage(PDRectangle.A4);
				document.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(document, page)) {
					invoicePage(new ShopPdfPen(content, font), logo, order, settings);
				}
			}
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException exception) {
			throw new UncheckedIOException(exception);
		}
	}

	/** Courier slips, four to a page. {@code weights} holds the grams of each order (missing means none counted). */
	public byte[] slips(List<ShopStaffOrder> orders, Map<UUID, Integer> weights) {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font = ShopPdfPen.font(document);
			for (int start = 0; start < orders.size(); start += 4) {
				PDPage page = new PDPage(PDRectangle.A4);
				document.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(document, page)) {
					ShopPdfPen pen = new ShopPdfPen(content, font);
					for (int slot = 0; slot < 4 && start + slot < orders.size(); slot++) {
						ShopStaffOrder order = orders.get(start + slot);
						slip(pen, (slot % 2) * SLIP_WIDTH, (slot / 2) * SLIP_HEIGHT, order, weights.getOrDefault(order.id(), 0));
					}
					pen.line(SLIP_WIDTH, 0, SLIP_WIDTH, PDRectangle.A4.getHeight(), DIVIDER, 0.6f);
					pen.line(0, SLIP_HEIGHT, PDRectangle.A4.getWidth(), SLIP_HEIGHT, DIVIDER, 0.6f);
				}
			}
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException exception) {
			throw new UncheckedIOException(exception);
		}
	}

	private static void invoicePage(ShopPdfPen pen, PDImageXObject logo, ShopStaffOrder order, ShopSettings.Values settings)
			throws IOException {
		float top = ShopPdfPen.header(pen, logo, "INVOICE", order.orderNo(), ShopPdfPen.date(order.createdAt()));
		pen.show(LEFT, top, 8.5f, GREY, "BILLED TO");
		ShopAddress address = order.address();
		float line = top + 16;
		if (address != null) {
			pen.show(LEFT, line, 12, INK, ShopPdfPen.text(address.recipientName()));
			line += 15;
			pen.show(LEFT, line, 9.5f, INK, ShopPdfPen.text(address.addressLine() + ", " + address.area() + ", " + address.district()));
			line += 14;
			pen.show(LEFT, line, 9.5f, INK, "Phone: " + ShopPdfPen.text(address.phone()));
		}
		pen.show(330, top, 8.5f, GREY, "ORDER");
		pen.show(330, top + 16, 9.5f, INK, "Delivery: " + deliveryLabel(order.deliveryKind()));
		pen.show(330, top + 30, 9.5f, INK, "Payment: " + paymentLabel(order.paymentKind()));
		float y = ShopPdfPen.items(pen, order.lines(), line + 26, MAX_INVOICE_ROWS);
		y = ShopPdfPen.total(pen, y, "Subtotal", ShopPdfPen.money(order.subtotal()), 10, INK);
		y = ShopPdfPen.total(pen, y, "Delivery",
				order.deliveryFee() == null || order.deliveryFee().signum() == 0 ? "Free" : ShopPdfPen.money(order.deliveryFee()), 10, INK);
		y = ShopPdfPen.total(pen, y, "Total", ShopPdfPen.money(order.total()), 11, INK);
		y = ShopPdfPen.total(pen, y, "Paid so far", ShopPdfPen.money(order.paid()), 10, GREEN);
		ShopPdfPen.total(pen, y, "Due", ShopPdfPen.money(order.due()), 11, INK);
		float footer = 744;
		for (String note : List.of(settings.invoiceFooterEn(), settings.invoiceFooterBn())) {
			if (note != null && !note.isBlank()) {
				pen.centre(footer, 9, GREY, note);
				footer += 14;
			}
		}
		pen.rule(LEFT, RIGHT, 758, DIVIDER, 0.8f);
		pen.centre(778, 9, GREY, "Thank you for choosing " + ShopPdfPen.COMPANY_NAME + ".");
	}

	/** One courier slip: the recipient, the phone, the address, the order code, what to collect, the weight and the courier. */
	private static void slip(ShopPdfPen pen, float x, float top, ShopStaffOrder order, int weight) throws IOException {
		float inset = x + 16;
		pen.show(inset, top + 22, 9, GREY, "SYMAM LAW  |  Bookstore");
		pen.show(inset, top + 50, 8, GREY, "TO");
		ShopAddress address = order.address();
		pen.show(inset, top + 66, 15, INK, address == null ? "-" : ShopPdfPen.text(address.recipientName()));
		pen.show(inset, top + 88, 11, INK, address == null ? "-" : ShopPdfPen.text(address.phone()));
		float line = top + 106;
		for (String part : wrap(address == null ? "-" : ShopPdfPen.text(address.addressLine() + ", " + address.area() + ", "
				+ address.district()), 38)) {
			pen.show(inset, line, 9.5f, INK, part);
			line += 14;
		}
		pen.show(inset, top + 200, 8, GREY, "ORDER");
		pen.show(inset, top + 214, 12, INK, order.orderNo());
		boolean collect = "COD".equals(order.paymentKind()) && order.due() != null && order.due().signum() > 0;
		pen.show(inset, top + 250, 8, GREY, collect ? "COLLECT ON DELIVERY" : "PAYMENT");
		pen.show(inset, top + 268, 15, collect ? INK : GREEN, collect ? ShopPdfPen.money(order.due()) : "Paid, nothing to collect");
		pen.show(inset, top + 300, 8, GREY, "WEIGHT");
		pen.show(inset, top + 314, 11, INK, weight > 0 ? weight + " g" : "-");
		pen.show(inset, top + 340, 8, GREY, "COPIES");
		pen.show(inset, top + 354, 11, INK, String.valueOf(order.itemCount()));
	}

	/** Splits text into lines of at most {@code width} characters, at spaces where possible; at most four lines. */
	static List<String> wrap(String text, int width) {
		List<String> lines = new ArrayList<>();
		StringBuilder current = new StringBuilder();
		for (String word : text.split(" ")) {
			if (current.length() > 0 && current.length() + 1 + word.length() > width) {
				lines.add(current.toString());
				current.setLength(0);
			}
			if (current.length() > 0) {
				current.append(' ');
			}
			current.append(word);
		}
		if (current.length() > 0) {
			lines.add(current.toString());
		}
		return lines.size() > 4 ? lines.subList(0, 4) : lines;
	}

	static String deliveryLabel(String kind) {
		return switch (kind == null ? "" : kind) {
			case "INSIDE" -> "Inside Rajshahi city";
			case "OUTSIDE" -> "Outside Rajshahi city";
			case "PICKUP" -> "Pickup at the centre";
			default -> "-";
		};
	}

	static String paymentLabel(String kind) {
		return switch (kind == null ? "" : kind) {
			case "ONLINE" -> "Paid online";
			case "COD" -> "Cash on delivery";
			case "PICKUP" -> "Pay at pickup";
			default -> "-";
		};
	}

}
