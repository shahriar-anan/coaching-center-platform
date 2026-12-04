package com.coachingcenter.api.exams;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;

/**
 * The admin result list as a landscape A4 PDF. The Bangla-capable font is embedded, so Bangla names print. A character the font
 * cannot draw prints as "?", and a long cell is cut with "...", so one name never breaks the layout. The header repeats on every
 * page and the footer says "Page n of N". Columns follow the view: the live view has a Rank column, and the retaken view adds the
 * student's live result.
 */
final class LiveExamResultPdf {

	private static final String FONT = "/fonts/NotoSansBengali.ttf";

	private static final float WIDTH = 842f;

	private static final float HEIGHT = 595f;

	private static final float MARGIN = 36f;

	private static final float USABLE = WIDTH - 2 * MARGIN;

	/** Height of the title block on the first page. */
	private static final float TITLE_BLOCK = 78f;

	private static final float HEADER_ROW = 20f;

	private static final float ROW = 16f;

	/** Space kept free at the bottom for the footer. */
	private static final float BOTTOM = 40f;

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter DOWNLOADED = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

	private static final Color GREY = new Color(0x55, 0x55, 0x55);

	private static final Color HEAD = new Color(0xE9, 0xEC, 0xEF);

	private static final Color PASS_COLOUR = new Color(0x1B, 0x7F, 0x3B);

	private static final Color FAIL_COLOUR = new Color(0xB4, 0x23, 0x18);

	private LiveExamResultPdf() {
	}

	/** One table column: its heading, its width weight, and the text of a row's cell. */
	private record Column(String header, float weight, Function<LiveExamResultExportService.Row, String> value) {
	}

	static byte[] render(LiveExamResultExportService.Export export) throws IOException {
		try (PDDocument document = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			PDType0Font font;
			try (InputStream in = LiveExamResultPdf.class.getResourceAsStream(FONT)) {
				if (in == null) {
					throw new IOException("Font not found on the classpath: " + FONT);
				}
				font = PDType0Font.load(document, in);
			}
			List<Column> columns = columns(export.view());
			List<int[]> pages = pages(export.rows().size());
			for (int index = 0; index < pages.size(); index++) {
				int[] range = pages.get(index);
				PDPage page = new PDPage(new PDRectangle(WIDTH, HEIGHT));
				document.addPage(page);
				try (PDPageContentStream content = new PDPageContentStream(document, page)) {
					float top = index == 0 ? titleBlock(content, font, export) : HEIGHT - MARGIN;
					table(content, font, columns, export.rows().subList(range[0], range[1]), top);
					text(content, font, 8f, WIDTH - MARGIN - 90f, MARGIN - 12f, 90f,
							"Page " + (index + 1) + " of " + pages.size(), GREY);
				}
			}
			document.save(out);
			return out.toByteArray();
		}
	}

	private static List<Column> columns(String view) {
		boolean ranked = LiveExamResultExportService.VIEW_LIVE.equals(view);
		boolean retaken = LiveExamResultExportService.VIEW_RETAKEN.equals(view);
		List<Column> columns = new ArrayList<>();
		if (ranked) {
			columns.add(new Column("Rank", 0.6f, r -> r.rank() == null ? "" : String.valueOf(r.rank())));
		}
		columns.add(new Column("Name", 2.4f, LiveExamResultExportService.Row::name));
		columns.add(new Column("Student code", 1.2f, LiveExamResultExportService.Row::studentCode));
		columns.add(new Column("Attempt", 1.0f, r -> LiveExamResultExportService.kindLabel(r.attemptKind())));
		columns.add(new Column("Score", 0.9f, r -> r.score() == null ? "" : r.score().toPlainString()));
		columns.add(new Column("Full marks", 0.9f, r -> String.valueOf(r.maximum())));
		columns.add(new Column("Percent", 0.9f, r -> r.percent() == null ? "" : r.percent().toPlainString() + "%"));
		columns.add(new Column("Result", 1.3f, r -> LiveExamResultExportService.tagLabel(r.tag())));
		if (retaken) {
			columns.add(new Column("Live score", 0.9f, r -> r.liveScore() == null ? "" : r.liveScore().toPlainString()));
			columns.add(new Column("Live result", 1.3f, r -> LiveExamResultExportService.tagLabel(r.liveTag())));
		}
		return columns;
	}

	/** Row ranges per page. The first page has the title block; every page has the column header and a footer. */
	private static List<int[]> pages(int count) {
		List<int[]> ranges = new ArrayList<>();
		int start = 0;
		boolean first = true;
		do {
			float top = first ? HEIGHT - MARGIN - TITLE_BLOCK : HEIGHT - MARGIN;
			int capacity = (int) Math.floor((top - HEADER_ROW - BOTTOM) / ROW);
			int end = Math.min(count, start + Math.max(1, capacity));
			ranges.add(new int[] { start, end });
			start = end;
			first = false;
		}
		while (start < count);
		return ranges;
	}

	private static float titleBlock(PDPageContentStream c, PDType0Font font, LiveExamResultExportService.Export export)
			throws IOException {
		float top = HEIGHT - MARGIN;
		text(c, font, 16f, MARGIN, top - 18f, USABLE, LiveExamResultExportService.title(export), Color.BLACK);
		String type = LiveExam.WRITTEN.equals(export.examType()) ? "Written" : "MCQ";
		text(c, font, 10f, MARGIN, top - 36f, USABLE,
				"Type: " + type + "    View: " + LiveExamResultExportService.viewLabel(export.view()) + "    Downloaded: "
						+ DOWNLOADED.format(export.generatedAt().atZone(DHAKA)) + " (Dhaka time)",
				GREY);
		text(c, font, 8f, MARGIN, top - 54f, USABLE,
				"Awaiting result: submitted, not released yet. In progress: not submitted yet. A blank score means no final result.",
				GREY);
		return top - TITLE_BLOCK;
	}

	private static void table(PDPageContentStream c, PDType0Font font, List<Column> columns,
			List<LiveExamResultExportService.Row> rows, float top) throws IOException {
		float total = 0f;
		for (Column column : columns) {
			total += column.weight();
		}
		float y = top - HEADER_ROW;
		c.setNonStrokingColor(HEAD);
		c.addRect(MARGIN, y, USABLE, HEADER_ROW);
		c.fill();
		float x = MARGIN;
		for (Column column : columns) {
			float width = USABLE * column.weight() / total;
			text(c, font, 9f, x + 4f, y + 6f, width - 8f, column.header(), Color.BLACK);
			x += width;
		}
		if (rows.isEmpty()) {
			text(c, font, 10f, MARGIN + 4f, y - ROW + 4f, USABLE, "No results yet", GREY);
			return;
		}
		for (int index = 0; index < rows.size(); index++) {
			LiveExamResultExportService.Row row = rows.get(index);
			float baseline = y - (index + 1) * ROW + 4f;
			x = MARGIN;
			for (Column column : columns) {
				float width = USABLE * column.weight() / total;
				String value = column.value().apply(row);
				text(c, font, TEXT, x + 4f, baseline, width - 8f, value, colourOf(value));
				x += width;
			}
		}
	}

	private static Color colourOf(String value) {
		if ("Pass".equals(value)) {
			return PASS_COLOUR;
		}
		return "Fail".equals(value) ? FAIL_COLOUR : Color.BLACK;
	}

	private static final float TEXT = 9f;

	private static void text(PDPageContentStream c, PDType0Font font, float size, float x, float y, float maxWidth, String raw,
			Color colour) throws IOException {
		String value = fit(font, size, maxWidth, safe(font, raw));
		if (value.isEmpty()) {
			return;
		}
		c.setNonStrokingColor(colour);
		c.beginText();
		c.setFont(font, size);
		c.newLineAtOffset(x, y);
		c.showText(value);
		c.endText();
	}

	/** Characters the font cannot draw become "?"; line breaks and runs of spaces become one space. */
	private static String safe(PDType0Font font, String raw) throws IOException {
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

	/** The text cut to fit the width, with "..." at the end when it was cut. */
	private static String fit(PDType0Font font, float size, float maxWidth, String value) throws IOException {
		if (width(font, size, value) <= maxWidth) {
			return value;
		}
		String cut = value;
		while (!cut.isEmpty() && width(font, size, cut + "...") > maxWidth) {
			cut = cut.substring(0, cut.length() - 1);
		}
		return cut.isEmpty() ? "" : cut + "...";
	}

	private static float width(PDType0Font font, float size, String value) throws IOException {
		return font.getStringWidth(value) / 1000f * size;
	}

}
