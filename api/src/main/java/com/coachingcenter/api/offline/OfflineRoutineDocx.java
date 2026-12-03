package com.coachingcenter.api.offline;

import static com.coachingcenter.api.offline.OfflineRoutineReader.DATE;
import static com.coachingcenter.api.offline.OfflineRoutineReader.DAY;
import static com.coachingcenter.api.offline.OfflineRoutineReader.SUBJECT;
import static com.coachingcenter.api.offline.OfflineRoutineReader.TIME;
import static com.coachingcenter.api.offline.OfflineRoutineReader.TOPICS;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

import com.coachingcenter.api.common.error.FieldErrorDetail;

/**
 * A Word (.docx) routine (4 Dec 2026). The first table whose header row has the routine's labels is read with Apache POI, cell text only,
 * and its rows are drawn with PDFBox as a plain PDF in the standard six-column layout: Date, Day, Subject, Instructor, Topics and Time,
 * the labels on the first page only, one line per row. The reader then reads that PDF like any other routine, so nothing after the upload
 * changes. The .docx itself is not kept.
 *
 * <p>The reader finds the columns from the midpoints between the label centres. Each label is centred on its column, and every cell's text
 * is kept between the two dividers of its column, so no text is read as crossing a column. The drawn PDF has no Bangla font: a table with
 * a character Helvetica cannot draw is refused, and so is a file with no matching table.
 */
final class OfflineRoutineDocx {

	private static final byte[] ZIP_MAGIC = { 'P', 'K', 3, 4 };

	private static final byte[] OLE_MAGIC = { (byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1, 0x1A, (byte) 0xE1 };

	private static final String DOCUMENT_PART = "word/document.xml";

	private static final float PAGE_WIDTH = 842f;

	private static final float PAGE_HEIGHT = 595f;

	private static final float MARGIN = 36f;

	/** Column widths in points, in the standard order (Date, Day, Subject, Instructor, Topics, Time). */
	private static final float[] WIDTHS = { 70f, 70f, 150f, 130f, 200f, 90f };

	private static final String[] LABELS = { "Date", "Day", "Subject", "Instructor", "Topics", "Time" };

	private static final float LABEL_SIZE = 9f;

	private static final float BODY_SIZE = 9f;

	private static final float TITLE_SIZE = 12f;

	/** Baselines, measured from the top of the page. */
	private static final float TITLE_TOP = 50f;

	private static final float HEADER_TOP = 80f;

	private static final float ROW_TOP = 106f;

	private static final float LATER_ROW_TOP = 60f;

	/**
	 * The distance between two row baselines. The reader joins lines closer than 20 points into one row, so this must stay above 20.
	 */
	private static final float ROW_PITCH = 22f;

	/** A row's rule lies this far below its baseline, between it and the next row. */
	private static final float RULE_BELOW = 11f;

	/** The lowest baseline on a page; a row that would start lower moves to the next page. */
	private static final float LAST_TOP = PAGE_HEIGHT - MARGIN;

	/** Text keeps this far from the dividers of its column (the reader's edge margin is 3 points). */
	private static final float SAFE = 4f;

	private static final int COLUMNS = 6;

	private static final String TITLE_PREFIX = "SYMAM LAW · ";

	private static final String TITLE_SUFFIX = " · Routine";

	private OfflineRoutineDocx() {
	}

	/** True when the bytes are a Word 2007+ file: a zip with a document part. Checked by content, not by name. */
	static boolean isDocx(byte[] bytes) {
		if (!startsWith(bytes, ZIP_MAGIC)) {
			return false;
		}
		try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
			for (ZipEntry entry = zip.getNextEntry(); entry != null; entry = zip.getNextEntry()) {
				if (DOCUMENT_PART.equals(entry.getName())) {
					return true;
				}
			}
			return false;
		}
		catch (IOException exception) {
			return false;
		}
	}

	/** True when the bytes are an old binary Word file (.doc), which is not read. */
	static boolean isOldDoc(byte[] bytes) {
		return startsWith(bytes, OLE_MAGIC);
	}

	/**
	 * The routine as a PDF, drawn from the .docx's first matching table. Refused with the reader's format message when no table matches,
	 * and with a field error on the file when the table has text the PDF cannot draw.
	 */
	static byte[] toPdf(byte[] docx, String title) {
		List<String[]> rows = readRows(docx);
		PDType1Font regular = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
		PDType1Font bold = new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
		for (String[] row : rows) {
			for (String value : row) {
				if (!drawable(regular, value)) {
					throw OfflineSupport.validation(List.of(new FieldErrorDetail("file",
							"This Word file has text the system cannot read yet (for example Bangla in the table). Save it as PDF and upload the PDF.")));
				}
			}
		}
		float[] centres = centres();
		List<List<String[]>> pages = paginate(rows);
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			for (int index = 0; index < pages.size(); index++) {
				PDPage page = new PDPage(new PDRectangle(PAGE_WIDTH, PAGE_HEIGHT));
				document.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(document, page)) {
					drawPage(content, regular, bold, centres, index == 0 ? title : null, pages.get(index), index == 0);
				}
			}
			document.save(out);
			return out.toByteArray();
		}
		catch (IOException exception) {
			throw OfflineRoutineReader.format();
		}
	}

	/** The rows of the first table whose header row has the routine's labels, each as six texts in the standard order. */
	private static List<String[]> readRows(byte[] docx) {
		try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(docx))) {
			for (XWPFTable table : document.getTables()) {
				List<String[]> rows = routine(table);
				if (rows != null) {
					return rows;
				}
			}
		}
		catch (IOException | RuntimeException exception) {
			throw OfflineRoutineReader.format();
		}
		throw OfflineRoutineReader.format();
	}

	/** The table's rows, or null when its header row lacks Date, Day, Subject, Topics or Time. Instructor is optional. */
	private static List<String[]> routine(XWPFTable table) {
		List<XWPFTableRow> all = table.getRows();
		if (all.isEmpty()) {
			return null;
		}
		List<XWPFTableCell> header = all.get(0).getTableCells();
		int[] source = new int[COLUMNS];
		Arrays.fill(source, -1);
		for (int cell = 0; cell < header.size(); cell++) {
			int label = OfflineRoutineReader.labelOf(collapse(header.get(cell).getText()));
			if (label >= 0 && source[label] < 0) {
				source[label] = cell;
			}
		}
		for (int label : new int[] { DATE, DAY, SUBJECT, TOPICS, TIME }) {
			if (source[label] < 0) {
				return null;
			}
		}
		List<String[]> rows = new ArrayList<>();
		for (XWPFTableRow row : all.subList(1, all.size())) {
			List<XWPFTableCell> cells = row.getTableCells();
			String[] values = new String[COLUMNS];
			boolean any = false;
			for (int column = 0; column < COLUMNS; column++) {
				int cell = source[column];
				values[column] = cell >= 0 && cell < cells.size() ? collapse(cells.get(cell).getText()) : "";
				any |= !values[column].isEmpty();
			}
			if (any) {
				rows.add(values);
			}
		}
		return rows;
	}

	/** Pages of rows: a new page when the next row would pass the bottom margin. Always at least one page. */
	private static List<List<String[]>> paginate(List<String[]> rows) {
		List<List<String[]>> pages = new ArrayList<>();
		List<String[]> current = new ArrayList<>();
		float top = ROW_TOP;
		for (String[] row : rows) {
			if (top > LAST_TOP) {
				pages.add(current);
				current = new ArrayList<>();
				top = LATER_ROW_TOP;
			}
			current.add(row);
			top += ROW_PITCH;
		}
		pages.add(current);
		return pages;
	}

	/** One page: on the first page the title and the header labels; then the rows, the rules and the column dividers. */
	private static void drawPage(PDPageContentStream content, PDType1Font regular, PDType1Font bold, float[] centres, String title,
			List<String[]> rows, boolean first) throws IOException {
		float tableTop = first ? HEADER_TOP - 11f : LATER_ROW_TOP - 14f;
		rule(content, tableTop);
		if (first) {
			String heading = TITLE_PREFIX + drawableOnly(bold, title == null ? "" : title) + TITLE_SUFFIX;
			text(content, bold, TITLE_SIZE, MARGIN, TITLE_TOP, fit(bold, TITLE_SIZE, heading, PAGE_WIDTH - 2 * MARGIN));
			for (int column = 0; column < COLUMNS; column++) {
				float width = bold.getStringWidth(LABELS[column]) / 1000f * LABEL_SIZE;
				text(content, bold, LABEL_SIZE, centres[column] - width / 2, HEADER_TOP, LABELS[column]);
			}
			rule(content, HEADER_TOP + 5f);
		}
		float top = first ? ROW_TOP : LATER_ROW_TOP;
		for (String[] row : rows) {
			for (int column = 0; column < COLUMNS; column++) {
				if (row[column].isEmpty()) {
					continue;
				}
				float left = zoneLeft(centres, column);
				String shown = fit(regular, BODY_SIZE, row[column], zoneRight(centres, column) - left);
				if (!shown.isEmpty()) {
					text(content, regular, BODY_SIZE, left, top, shown);
				}
			}
			rule(content, top + RULE_BELOW);
			top += ROW_PITCH;
		}
		float bottom = top - ROW_PITCH + RULE_BELOW;
		for (int divider = 0; divider <= COLUMNS; divider++) {
			float x = divider == 0 ? MARGIN : divider == COLUMNS ? PAGE_WIDTH - MARGIN : divider(centres, divider - 1);
			line(content, x, tableTop, x, bottom);
		}
	}

	/** Column centres: each column's centre, from the left margin and the fixed widths. */
	private static float[] centres() {
		float[] centres = new float[COLUMNS];
		float left = MARGIN;
		for (int column = 0; column < COLUMNS; column++) {
			centres[column] = left + WIDTHS[column] / 2;
			left += WIDTHS[column];
		}
		return centres;
	}

	/** The divider between column {@code column} and the next: the midpoint of their centres, which is where the reader puts it. */
	private static float divider(float[] centres, int column) {
		return (centres[column] + centres[column + 1]) / 2;
	}

	private static float zoneLeft(float[] centres, int column) {
		return column == 0 ? MARGIN : divider(centres, column - 1) + SAFE;
	}

	private static float zoneRight(float[] centres, int column) {
		return column == COLUMNS - 1 ? PAGE_WIDTH - MARGIN : divider(centres, column) - SAFE;
	}

	/** The text cut from its end until it fits the width. */
	private static String fit(PDType1Font font, float size, String text, float width) throws IOException {
		String shown = text;
		while (!shown.isEmpty() && font.getStringWidth(shown) / 1000f * size > width) {
			shown = shown.substring(0, shown.length() - 1);
		}
		return shown.trim();
	}

	private static void text(PDPageContentStream content, PDType1Font font, float size, float x, float top, String text) throws IOException {
		content.beginText();
		content.setFont(font, size);
		content.newLineAtOffset(x, PAGE_HEIGHT - top);
		content.showText(text);
		content.endText();
	}

	private static void rule(PDPageContentStream content, float top) throws IOException {
		line(content, MARGIN, top, PAGE_WIDTH - MARGIN, top);
	}

	/** One thin line between two points, given from the top of the page. */
	private static void line(PDPageContentStream content, float x1, float y1, float x2, float y2) throws IOException {
		content.setLineWidth(0.5f);
		content.moveTo(x1, PAGE_HEIGHT - y1);
		content.lineTo(x2, PAGE_HEIGHT - y2);
		content.stroke();
	}

	private static boolean drawable(PDType1Font font, String text) {
		try {
			font.encode(text);
			return true;
		}
		catch (IOException | IllegalArgumentException exception) {
			return false;
		}
	}

	/** The text with each character the font cannot draw replaced by a hyphen. */
	private static String drawableOnly(PDType1Font font, String text) {
		StringBuilder out = new StringBuilder();
		text.codePoints().forEach(code -> {
			String character = new String(Character.toChars(code));
			out.append(drawable(font, character) ? character : "-");
		});
		return out.toString();
	}

	/** Spaces (including no-break ones) collapsed to one space, and trimmed. */
	private static String collapse(String text) {
		return text == null ? "" : text.replaceAll("[\\s\\u00A0]+", " ").trim();
	}

	private static boolean startsWith(byte[] bytes, byte[] magic) {
		return bytes.length >= magic.length && Arrays.equals(Arrays.copyOf(bytes, magic.length), magic);
	}

}
