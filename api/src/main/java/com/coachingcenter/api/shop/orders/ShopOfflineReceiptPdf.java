package com.coachingcenter.api.shop.orders;

import static com.coachingcenter.api.shop.orders.ShopPdfPen.DIVIDER;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.GREEN;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.GREY;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.INK;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.LEFT;
import static com.coachingcenter.api.shop.orders.ShopPdfPen.RIGHT;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.shop.ShopReturns;

/**
 * The receipt of an offline book sale at the shop counter: the buyer, how it was paid, the items and the totals. A voided sale prints
 * "VOID" under the header. Bangla titles and names print, as the font is embedded.
 */
@Component
public class ShopOfflineReceiptPdf {

	/** Items shown on the receipt; any more are counted as "and N more". */
	private static final int MAX_ROWS = 15;

	/** Returns shown on the receipt; any more are counted as "and N more". */
	private static final int MAX_RETURNS = 5;

	private static final Color RED = new Color(0xb4, 0x23, 0x18);

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

	/**
	 * The receipt as a one-page PDF. {@code listTotal} is the list price of the lines, {@code subtotal} their sum, and {@code total} the
	 * subtotal less the whole-sale discount {@code saleDiscount} (its percent when it was typed as one). Each return is listed under the
	 * totals.
	 */
	public byte[] render(String saleCode, LocalDate soldOn, String buyerName, String buyerPhone, String method, List<ShopOrderLine> lines,
			BigDecimal listTotal, BigDecimal subtotal, BigDecimal saleDiscount, BigDecimal saleDiscountPercent, BigDecimal total,
			List<ShopReturns.View> returns, boolean voided) {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font = ShopPdfPen.font(document);
			PDImageXObject logo = ShopPdfPen.logo(document);
			document.getDocumentInformation().setTitle(saleCode);
			PDPage page = new PDPage(PDRectangle.A4);
			document.addPage(page);
			try (PDPageContentStream content = new PDPageContentStream(document, page)) {
				ShopPdfPen pen = new ShopPdfPen(content, font);
				float top = ShopPdfPen.header(pen, logo, "SALE RECEIPT", saleCode, soldOn.format(DAY));
				if (voided) {
					pen.show(LEFT, top, 26, RED, "VOID");
					top += 40;
				}
				top = buyer(pen, buyerName, buyerPhone, method, top);
				top = ShopPdfPen.items(pen, lines, top, MAX_ROWS);
				top = totals(pen, listTotal, subtotal, saleDiscount, saleDiscountPercent, total, top);
				returns(pen, returns, top);
				footer(pen);
			}
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException exception) {
			throw new UncheckedIOException(exception);
		}
	}

	/** Who bought, when a name or phone was given, and how it was paid. Returns the top below the block. */
	private static float buyer(ShopPdfPen pen, String buyerName, String buyerPhone, String method, float top) throws IOException {
		float line = top;
		if (buyerName != null || buyerPhone != null) {
			pen.show(LEFT, line, 8.5f, GREY, "SOLD TO");
			line += 16;
			if (buyerName != null) {
				pen.show(LEFT, line, 12, INK, buyerName);
				line += 15;
			}
			if (buyerPhone != null) {
				pen.show(LEFT, line, 9.5f, INK, "Phone: " + buyerPhone);
				line += 14;
			}
		}
		pen.show(LEFT, line, 9.5f, INK, "Paid by: " + methodLabel(method));
		return line + 24;
	}

	/**
	 * The list price (when it differs), the discount on the lines (when there is one), the subtotal and the whole-sale discount (when there
	 * is one), and the total paid. Returns the top below the block.
	 */
	private static float totals(ShopPdfPen pen, BigDecimal listTotal, BigDecimal subtotal, BigDecimal saleDiscount,
			BigDecimal saleDiscountPercent, BigDecimal total, float top) throws IOException {
		float y = top;
		if (listTotal.compareTo(subtotal) != 0) {
			y = ShopPdfPen.total(pen, y, "List price", ShopPdfPen.money(listTotal), 10, INK);
		}
		BigDecimal lineDiscount = listTotal.subtract(subtotal);
		if (lineDiscount.signum() > 0) {
			y = ShopPdfPen.total(pen, y, "Discount", ShopPdfPen.money(lineDiscount), 10, INK);
		}
		if (saleDiscount.signum() > 0) {
			y = ShopPdfPen.total(pen, y, "Subtotal", ShopPdfPen.money(subtotal), 10, INK);
			String label = saleDiscountPercent == null ? "Discount on the whole sale"
					: "Discount on the whole sale (" + saleDiscountPercent.stripTrailingZeros().toPlainString() + "%)";
			y = ShopPdfPen.total(pen, y, label, ShopPdfPen.money(saleDiscount), 10, INK);
		}
		y = ShopPdfPen.total(pen, y, "Total paid", ShopPdfPen.money(total), 11, GREEN);
		return y + 8;
	}

	/** One line per return: its date, the copies taken back and the refund. Returns the top below them. */
	private static float returns(ShopPdfPen pen, List<ShopReturns.View> returns, float top) throws IOException {
		float y = top;
		int shown = 0;
		for (ShopReturns.View back : returns) {
			if (shown == MAX_RETURNS) {
				break;
			}
			int copies = back.lines().stream().mapToInt(ShopReturns.Line::qty).sum();
			String refund = back.refundAmount().signum() > 0 ? "refund " + ShopPdfPen.money(back.refundAmount()) : "no refund";
			pen.show(LEFT, y + 12, 9.5f, INK, "Returned " + DAY.format(back.refundedOn()) + ": " + copies
					+ (copies == 1 ? " copy" : " copies") + ", " + refund);
			y += 16;
			shown++;
		}
		if (returns.size() > shown) {
			pen.show(LEFT, y + 12, 9, GREY, "and " + (returns.size() - shown) + " more returns");
			y += 16;
		}
		return y;
	}

	private static void footer(ShopPdfPen pen) throws IOException {
		pen.centre(744, 8.5f, GREY, "This is a computer-generated receipt. No signature is required.");
		pen.rule(LEFT, RIGHT, 758, DIVIDER, 0.8f);
		pen.centre(778, 11, INK, "Thank you for choosing " + ShopPdfPen.COMPANY_NAME + "!");
		pen.centre(794, 8.5f, GREY, "For support, email " + ShopPdfPen.COMPANY_EMAIL + " or call " + ShopPdfPen.COMPANY_PHONE + ".");
	}

	/** The label printed for a payment method. */
	static String methodLabel(String method) {
		return switch (method) {
			case "CASH" -> "Cash";
			case "BKASH" -> "bKash";
			case "NAGAD" -> "Nagad";
			case "CARD" -> "Card";
			default -> "Other";
		};
	}

}
