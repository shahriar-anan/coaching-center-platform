package com.coachingcenter.api.shop.orders;

import java.awt.Color;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.core.io.ClassPathResource;

/**
 * The drawing helpers of the bookstore's PDFs (receipt, invoice, slips): A4 in points, the embedded Bangla-capable font, the company block
 * and the items table. Every text is made safe for the font first: a character it cannot draw becomes "?".
 */
final class ShopPdfPen {

	static final float PAGE_HEIGHT = PDRectangle.A4.getHeight();

	static final float LEFT = 50f;

	static final float RIGHT = 545f;

	static final Color INK = new Color(0x1c, 0x24, 0x30);

	static final Color GREY = new Color(0x5d, 0x65, 0x78);

	static final Color DIVIDER = new Color(0xd8, 0xdc, 0xe3);

	static final Color HEADER_FILL = new Color(0xf3, 0xf5, 0xf8);

	static final Color GREEN = new Color(0x1f, 0x7a, 0x4d);

	private static final String FONT = "/fonts/NotoSansBengali.ttf";

	private static final String LOGO = "receipt/logo.png";

	private static final float LOGO_WIDTH = 150f;

	static final String COMPANY_NAME = "SYMAM LAW";

	static final String COMPANY_WEBSITE = "symamlaw.com";

	static final String COMPANY_EMAIL = "info@symamlaw.com";

	static final String COMPANY_PHONE = "+8801601561225";

	static final String COMPANY_ADDRESS = "Binodpur Bazar, Motihar, Rajshahi, Bangladesh";

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd MMM, yyyy", Locale.ENGLISH);

	private final PDPageContentStream content;

	private final PDType0Font font;

	ShopPdfPen(PDPageContentStream content, PDType0Font font) {
		this.content = content;
		this.font = font;
	}

	static PDType0Font font(PDDocument document) throws IOException {
		try (InputStream in = ShopPdfPen.class.getResourceAsStream(FONT)) {
			if (in == null) {
				throw new IOException("Font not found on the classpath: " + FONT);
			}
			return PDType0Font.load(document, in);
		}
	}

	static PDImageXObject logo(PDDocument document) throws IOException {
		try (InputStream in = new ClassPathResource(LOGO).getInputStream()) {
			return PDImageXObject.createFromByteArray(document, in.readAllBytes(), "symam-law-logo");
		}
	}

	/** The company block, the logo and the title of an A4 page. Returns the top of the first block below them. */
	static float header(ShopPdfPen pen, PDImageXObject logo, String title, String reference, String date) throws IOException {
		pen.show(LEFT, 62, 22, INK, COMPANY_NAME);
		pen.show(LEFT, 80, 10, GREY, "Bookstore");
		float top = 98;
		for (String line : List.of("Website: " + COMPANY_WEBSITE, "Email: " + COMPANY_EMAIL, "Phone: " + COMPANY_PHONE,
				"Address: " + COMPANY_ADDRESS)) {
			pen.show(LEFT, top, 9, GREY, line);
			top += 13;
		}
		float logoHeight = LOGO_WIDTH * logo.getHeight() / logo.getWidth();
		pen.image(logo, RIGHT - LOGO_WIDTH, 40, LOGO_WIDTH, logoHeight);
		float titleTop = 40 + logoHeight + 16;
		pen.showRight(RIGHT, titleTop, 13, INK, title);
		pen.showRight(RIGHT, titleTop + 16, 10, INK, reference);
		pen.showRight(RIGHT, titleTop + 30, 10, GREY, "Date: " + date);
		float rule = Math.max(top, titleTop + 46) + 8;
		pen.rule(LEFT, RIGHT, rule, DIVIDER, 0.8f);
		return rule + 16;
	}

	/** The items table: a grey heading, one row a line, and "and N more" when the rows run out. Returns the top below it. */
	static float items(ShopPdfPen pen, List<ShopOrderLine> lines, float top, int maxRows) throws IOException {
		pen.fill(LEFT, top, RIGHT - LEFT, 22, HEADER_FILL);
		pen.show(LEFT + 8, top + 15, 9, INK, "Item");
		pen.showRight(400, top + 15, 9, INK, "Qty");
		pen.showRight(470, top + 15, 9, INK, "Price");
		pen.showRight(RIGHT - 8, top + 15, 9, INK, "Total");
		float y = top + 22;
		int shown = 0;
		for (ShopOrderLine line : lines) {
			if (shown == maxRows) {
				break;
			}
			pen.show(LEFT + 8, y + 15, 9.5f, INK, (line.setId() != null ? "Set: " : "") + text(line.title()));
			pen.showRight(400, y + 15, 9.5f, INK, String.valueOf(line.qty()));
			pen.showRight(470, y + 15, 9.5f, INK, money(line.unitPrice()));
			pen.showRight(RIGHT - 8, y + 15, 9.5f, INK, money(line.lineTotal()));
			pen.rule(LEFT, RIGHT, y + 22, DIVIDER, 0.6f);
			y += 22;
			shown++;
		}
		if (lines.size() > shown) {
			pen.show(LEFT + 8, y + 14, 9, GREY, "and " + (lines.size() - shown) + " more");
			y += 20;
		}
		return y + 10;
	}

	/** One label and value on the right of a totals block. Returns the top of the next line. */
	static float total(ShopPdfPen pen, float top, String label, String value, float size, Color color) throws IOException {
		pen.showRight(430, top + 12, size, color, label);
		pen.showRight(RIGHT - 8, top + 12, size, color, value);
		return top + 18;
	}

	static String date(Instant instant) {
		return DAY.format(ZonedDateTime.ofInstant(instant, DHAKA));
	}

	static String money(BigDecimal amount) {
		return amount == null ? "-" : "BDT " + amount.setScale(2, RoundingMode.HALF_UP).toPlainString();
	}

	/** The street, area and district of an address, or "Pickup at the centre" when it has none (a pickup order). */
	static String place(ShopAddress address) {
		String joined = java.util.stream.Stream.of(address.addressLine(), address.area(), address.district())
			.filter(part -> part != null && !part.isBlank())
			.collect(java.util.stream.Collectors.joining(", "));
		return joined.isEmpty() ? "Pickup at the centre" : text(joined);
	}

	static String text(String value) {
		return value == null || value.isBlank() ? "-" : value.replaceAll("\\s+", " ").trim();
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
		line(fromX, top, toX, top, color, weight);
	}

	/** A straight line between two points, given from the top of the page. */
	void line(float fromX, float fromTop, float toX, float toTop, Color color, float weight) throws IOException {
		content.setStrokingColor(color);
		content.setLineWidth(weight);
		content.moveTo(fromX, PAGE_HEIGHT - fromTop);
		content.lineTo(toX, PAGE_HEIGHT - toTop);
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

	float width(String value, float size) throws IOException {
		return font.getStringWidth(safe(value)) / 1000f * size;
	}

	/** Characters the font cannot draw become "?"; line breaks and runs of spaces become one space. */
	String safe(String raw) throws IOException {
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
