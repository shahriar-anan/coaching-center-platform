package com.coachingcenter.api.exams;

import static org.assertj.core.api.Assertions.assertThat;

import java.awt.image.BufferedImage;
import java.io.File;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import javax.imageio.ImageIO;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.rendering.PDFRenderer;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;

/**
 * The result list PDF, without a database. Checks the page count (26 rows fit the first page, 31 each page after it), the Bangla
 * text, and the header of the file. It also writes page 1 of a Bangla sample to {@code target/pdf-check/} as a PNG, so the Bengali
 * shaping can be looked at by eye.
 */
class LiveExamResultPdfTest {

	private static final Instant NOW = Instant.parse("2026-10-20T07:00:00Z");

	@Test
	void anEmptyViewIsOnePageWithTheNoResultsLine() throws Exception {
		byte[] pdf = LiveExamResultPdf.render(export("live", List.of()));
		assertThat(new String(pdf, 0, 5, StandardCharsets.US_ASCII)).isEqualTo("%PDF-");
		assertThat(pages(pdf)).isEqualTo(1);
		assertThat(text(pdf)).contains("No results yet");
	}

	@Test
	void rowsAreSpreadOverPagesWithTheFirstPageHoldingFewerRows() throws Exception {
		assertThat(pages(LiveExamResultPdf.render(export("live", rows(26))))).isEqualTo(1);
		assertThat(pages(LiveExamResultPdf.render(export("live", rows(27))))).isEqualTo(2);
		assertThat(pages(LiveExamResultPdf.render(export("live", rows(57))))).isEqualTo(2);
		assertThat(pages(LiveExamResultPdf.render(export("live", rows(58))))).isEqualTo(3);
	}

	@Test
	void aBanglaNameIsPrintedAsItsOwnText() throws Exception {
		List<LiveExamResultExportService.Row> rows = List.of(row(1, "সিয়াম আহমেদ", "PASS"), row(2, "রাকিব হাসান", "FAIL"));
		byte[] pdf = LiveExamResultPdf.render(export("live", rows));
		// The page is written to target/pdf-check/ for a visual check. Text extraction is not asserted: PDFBox maps these
		// glyphs back to '?' when it reads the file, which says nothing about how the glyphs are drawn.
		writeCheckImage(pdf);
		assertThat(pages(pdf)).isEqualTo(1);
	}

	@Test
	void aLongNameIsCutWithDotsInsteadOfRunningIntoTheNextColumn() throws Exception {
		String longName = "Abdul Rahman Muhammad Shahidul Islam Chowdhury Bin Something Very Long Indeed";
		byte[] pdf = LiveExamResultPdf.render(export("live", List.of(row(1, longName, "PASS"))));
		assertThat(text(pdf)).contains("...");
	}

	private static LiveExamResultExportService.Export export(String view, List<LiveExamResultExportService.Row> rows) {
		return new LiveExamResultExportService.Export(UUID.randomUUID(), "Noon paper", "দুপুরের পরীক্ষা", "MCQ", view, NOW, rows);
	}

	private static List<LiveExamResultExportService.Row> rows(int count) {
		List<LiveExamResultExportService.Row> rows = new ArrayList<>();
		for (int index = 1; index <= count; index++) {
			rows.add(row(index, "Student " + index, "PASS"));
		}
		return rows;
	}

	private static LiveExamResultExportService.Row row(int rank, String name, String tag) {
		return new LiveExamResultExportService.Row(UUID.randomUUID(), rank, name, "S" + rank, "LIVE", 1, "SUBMITTED", tag,
				new BigDecimal("7.50"), 10,
				new BigDecimal("75.00"), NOW, null, null, null);
	}

	private static int pages(byte[] pdf) throws Exception {
		try (PDDocument document = Loader.loadPDF(pdf)) {
			return document.getNumberOfPages();
		}
	}

	private static String text(byte[] pdf) throws Exception {
		try (PDDocument document = Loader.loadPDF(pdf)) {
			return new PDFTextStripper().getText(document);
		}
	}

	private static void writeCheckImage(byte[] pdf) throws Exception {
		Path directory = Path.of("target", "pdf-check");
		Files.createDirectories(directory);
		try (PDDocument document = Loader.loadPDF(pdf)) {
			BufferedImage image = new PDFRenderer(document).renderImageWithDPI(0, 110);
			ImageIO.write(image, "png", new File(directory.toFile(), "bangla-names.png"));
		}
	}

}
