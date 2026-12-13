package com.coachingcenter.api.shop.orders;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

/**
 * The receipt of a bookstore order: what was paid, the items, the totals and what is still due. The Bangla-capable font is embedded,
 * so Bangla titles and names print; a character the font cannot draw becomes "?".
 */
@Component
public class ShopReceiptPdf {

	private static final String FONT = "/fonts/NotoSansBengali.ttf";

	private static final String LOGO = "receipt/logo.png";

	private static final String COMPANY_NAME = "SYMAM LAW";

	private static final String COMPANY_TAGLINE = "Bookstore";

	private static final String COMPANY_WEBSITE = "symamlaw.com";

	private static final String COMPANY_EMAIL = "info@symamlaw.com";

	private static final String COMPANY_PHONE = "+8801601561225";

	private static final String COMPANY_ADDRESS = "Binodpur Bazar, Motihar, Rajshahi, Bangladesh";

	private static final Color INK = new Color(0x1c, 0x24, 0x30);

	private static final Color GREY = new Color(0x5d, 0x65, 0x78);

	private static final Color DIVIDER = new Color(0xd8, 0xdc, 0xe3);

	private static final Color HEADER_FILL = new Color(0xf3, 0xf5, 0xf8);

	private static final Color GREEN = new Color(0x1f, 0x7a, 0x4d);

	private static final float LEFT = 50f;

	private static final float RIGHT = 545f;

	private static final float LOGO_WIDTH = 150f;

	private static final float PAGE_HEIGHT = PDRectangle.A4.getHeight();

	private static final int MAX_ITEMS = 15;

	private static final int MAX_PAYMENTS = 5;

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd MMM, yyyy", Locale.ENGLISH);

	/** The receipt as a one-page PDF. */
	public byte[] render(ShopMyOrder order, List<ShopPaidPayment> payments) {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font = font(document);
			PDImageXObject logo = PDImageXObject.createFromByteArray(document, logoBytes(), "symam-law-logo");
			document.getDocumentInformation().setTitle(order.orderNo());
			PDPage page = new PDPage(PDRectangle.A4);
			document.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(document, page)) {
				Pen pen = new Pen(content, font);
				float top = header(pen, logo, order);
				top = billedTo(pen, order, top);
				top = items(pen, order, top);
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

	private static PDType0Font font(PDDocument document) throws IOException {
		try (InputStream in = ShopReceiptPdf.class.getResourceAsStream(FONT)) {
			if (in == null) {
				throw new IOException("Font not found on the classpath: " + FONT);
			}
			return PDType0Font.load(document, in);
		}
	}

	private static byte[] logoBytes() throws IOException {
		Resource logo = new ClassPathResource(LOGO);
		try (InputStream in = logo.getInputStream()) {
			return in.readAllBytes();
		}
	}

	private static float header(Pen pen, PDImageXObject logo, ShopMyOrder order) throws IOException {
		pen.show(LEFT, 62, 22, INK, COMPANY_NAME);
		pen.show(LEFT, 80, 10, GREY, COMPANY_TAGLINE);
		float top = 98;
		for (String line : List.of("Website: " + COMPANY_WEBSITE, "Email: " + COMPANY_EMAIL, "Phone: " + COMPANY_PHONE,
				"Address: " + COMPANY_ADDRESS)) {
			pen.show(LEFT, top, 9, GREY, line);
			top += 13;
		}
		float logoHeight = LOGO_WIDTH * logo.getHeight() / logo.getWidth();
		pen.image(logo, RIGHT - LOGO_WIDTH, 40, LOGO_WIDTH, logoHeight);
		float titleTop = 40 + logoHeight + 16;
		pen.showRight(RIGHT, titleTop, 13, INK, "PAYMENT RECEIPT");
		pen.showRight(RIGHT, titleTop + 16, 10, INK, order.orderNo());
		pen.showRight(RIGHT, titleTop + 30, 10, GREY, "Date: " + DAY.format(ZonedDateTime.ofInstant(order.createdAt(), DHAKA)));
		pen.rule(LEFT, RIGHT, Math.max(top, titleTop + 46) + 8, DIVIDER, 0.8f);
		return Math.max(top, titleTop + 46) + 24;
	}

	private static float billedTo(Pen pen, ShopMyOrder order, float top) throws IOException {
		pen.show(LEFT, top, 8.5f, GREY, "BILLED TO");
		ShopAddress address = order.address();
		float line = top + 16;
		if (address != null) {
			pen.show(LEFT, line, 12, INK, text(address.recipientName()));
			line += 15;
			pen.show(LEFT, line, 9.5f, INK, text(address.addressLine() + ", " + address.area() + ", " + address.district()));
			line += 14;
			pen.show(LEFT, line, 9.5f, INK, "Phone: " + text(address.phone()));
			line += 14;
		}
		return line + 10;
	}

	private static float items(Pen pen, ShopMyOrder order, float top) throws IOException {
		pen.fill(LEFT, top, RIGHT - LEFT, 22, HEADER_FILL);
		pen.show(LEFT + 8, top + 15, 9, INK, "Item");
		pen.showRight(400, top + 15, 9, INK, "Qty");
		pen.showRight(470, top + 15, 9, INK, "Price");
		pen.showRight(RIGHT - 8, top + 15, 9, INK, "Total");
		float y = top + 22;
		int shown = 0;
		for (ShopOrderLine line : order.lines()) {
			if (shown == MAX_ITEMS) {
				break;
			}
			String title = (line.setId() != null ? "Set: " : "") + text(line.title());
			pen.show(LEFT + 8, y + 15, 9.5f, INK, title);
			pen.showRight(400, y + 15, 9.5f, INK, String.valueOf(line.qty()));
			pen.showRight(470, y + 15, 9.5f, INK, money(line.unitPrice()));
			pen.showRight(RIGHT - 8, y + 15, 9.5f, INK, money(line.lineTotal()));
			pen.rule(LEFT, RIGHT, y + 22, DIVIDER, 0.6f);
			y += 22;
			shown++;
		}
		if (order.lines().size() > shown) {
			pen.show(LEFT + 8, y + 14, 9, GREY, "and " + (order.lines().size() - shown) + " more");
			y += 20;
		}
		return y + 10;
	}

	private static float totals(Pen pen, ShopMyOrder order, float top) throws IOException {
		float y = top;
		y = line(pen, y, "Subtotal", money(order.subtotal()), 10, INK);
		y = line(pen, y, "Delivery", order.deliveryFee() == null || order.deliveryFee().signum() == 0 ? "Free" : money(order.deliveryFee()),
				10, INK);
		y = line(pen, y, "Total", money(order.total()), 11, INK);
		y = line(pen, y, "Paid so far", money(order.paid()), 11, GREEN);
		y = line(pen, y, "Due on delivery or at pickup", money(order.due()), 10, INK);
		return y + 8;
	}

	private static float line(Pen pen, float top, String label, String value, float size, Color color) throws IOException {
		pen.showRight(430, top + 12, size, color, label);
		pen.showRight(RIGHT - 8, top + 12, size, color, value);
		return top + 18;
	}

	private static void payments(Pen pen, List<ShopPaidPayment> payments, float top) throws IOException {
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
			String date = payment.paidAt() == null ? "-" : DAY.format(ZonedDateTime.ofInstant(payment.paidAt(), DHAKA));
			pen.show(LEFT + 8, y + 11, 9.5f, INK, purposeLabel(payment.purpose()) + "  (" + date + ")");
			pen.show(300, y + 11, 9, GREY, "Ref " + text(payment.tranId()));
			pen.showRight(RIGHT - 8, y + 11, 9.5f, INK, money(payment.amount()));
			y += 17;
			shown++;
		}
	}

	private static void footer(Pen pen) throws IOException {
		pen.centre(744, 8.5f, GREY, "This is a computer-generated receipt. No signature is required.");
		pen.rule(LEFT, RIGHT, 758, DIVIDER, 0.8f);
		pen.centre(778, 11, INK, "Thank you for choosing " + COMPANY_NAME + "!");
		pen.centre(794, 8.5f, GREY, "For support, email " + COMPANY_EMAIL + " or call " + COMPANY_PHONE + ".");
	}

	static String purposeLabel(String purpose) {
		return "DELIVERY_FEE".equals(purpose) ? "Delivery charge (advance)" : "Book payment";
	}

	private static String money(BigDecimal amount) {
		return amount == null ? "-" : "BDT " + amount.setScale(2, RoundingMode.HALF_UP).toPlainString();
	}

	private static String text(String value) {
		return value == null || value.isBlank() ? "-" : value.replaceAll("\\s+", " ").trim();
	}

	/** One page being drawn: the font, the stream, and the drawing calls. Every text is made safe for the font first. */
	private static final class Pen {

		private final PDPageContentStream content;

		private final PDType0Font font;

		Pen(PDPageContentStream content, PDType0Font font) {
			this.content = content;
			this.font = font;
		}

		void show(float x, float top, float size, Color color, String value) throws IOException {
			String safe = safe(value);
			if (safe.isEmpty()) {
				return;
			}
			content.beginText();
			content.setFont(font, size);
			content.setNonStrokingColor(color);
			content.newLineAtOffset(x, PAGE_HEIGHT - top);
			content.showText(safe);
			content.endText();
		}

		void showRight(float right, float top, float size, Color color, String value) throws IOException {
			show(right - width(value, size), top, size, color, value);
		}

		void centre(float top, float size, Color color, String value) throws IOException {
			show((RIGHT + LEFT) / 2 - width(value, size) / 2, top, size, color, value);
		}

		void rule(float fromX, float toX, float top, Color color, float weight) throws IOException {
			content.setStrokingColor(color);
			content.setLineWidth(weight);
			content.moveTo(fromX, PAGE_HEIGHT - top);
			content.lineTo(toX, PAGE_HEIGHT - top);
			content.stroke();
		}

		void fill(float x, float top, float w, float h, Color color) throws IOException {
			content.setNonStrokingColor(color);
			content.addRect(x, PAGE_HEIGHT - top - h, w, h);
			content.fill();
		}

		void image(PDImageXObject image, float x, float top, float w, float h) throws IOException {
			content.drawImage(image, x, PAGE_HEIGHT - top - h, w, h);
		}

		private float width(String value, float size) throws IOException {
			return font.getStringWidth(safe(value)) / 1000f * size;
		}

		/** Characters the font cannot draw become "?"; line breaks and runs of spaces become one space. */
		private String safe(String raw) throws IOException {
			String value = raw == null ? "" : raw.replaceAll("\\s+", " ").trim();
			StringBuilder out = new StringBuilder();
			for (int codePoint : value.codePoints().toArray()) {
				String character = new String(Character.toChars(codePoint));
				try {
					font.encode(character);
					out.append(character);
				}
				catch (IllegalArgumentException missing) {
					out.append('?');
				}
			}
			return out.toString();
		}

	}

}
