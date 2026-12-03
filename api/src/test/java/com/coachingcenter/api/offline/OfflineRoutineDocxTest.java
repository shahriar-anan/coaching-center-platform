package com.coachingcenter.api.offline;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;

import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import com.coachingcenter.api.common.error.ApiException;

/** The Word routine reader on its own: the December .docx, and small Word files made here. 4 Dec 2026. */
class OfflineRoutineDocxTest {

	private static final String DECEMBER_DOCX = "fixtures/routine/20th BJS Foundation Batch- DECEMBER. - 02 Batch.docx";

	private static final String DECEMBER_PDF = "fixtures/routine/20th BJS Foundation Batch- DECEMBER. - 02 Batch.pdf";

	@Test
	void theDecemberWordFileIsDrawnAsARoutineWithOneRowPerNonBlankTableRow() throws IOException {
		byte[] docx = resource(DECEMBER_DOCX);

		byte[] pdf = OfflineRoutineDocx.toPdf(docx, "BJS Foundation");

		List<OfflineRoutineReader.RawRow> rows = OfflineRoutineReader.read(pdf).rows();
		assertThat(rows).hasSize(nonBlankBodyRows(docx));
		OfflineRoutineReader.RawRow first = rows.get(0);
		assertThat(first.date()).isEqualTo("05-12-2026");
		assertThat(first.subject()).isEqualTo("Limitation Act");
		assertThat(first.topic()).isEqualTo("Lecture-01");
	}

	/**
	 * 4 Dec 2026: the same routine as a PDF and as a Word file gives the same rows. The PDF draws the 19 December date at the bottom of its
	 * two-row block, below both lines; the reader used to give it to the second row and left "Penal Code, Lecture-10" under 18 December.
	 */
	@Test
	void theDecemberPdfAndTheDecemberWordFileGiveTheSameRows() throws IOException {
		List<OfflineRoutineReader.RawRow> fromPdf = OfflineRoutineReader.read(resource(DECEMBER_PDF)).rows();
		List<OfflineRoutineReader.RawRow> fromWord = OfflineRoutineReader.read(OfflineRoutineDocx.toPdf(resource(DECEMBER_DOCX), "BJS Foundation"))
			.rows();

		assertThat(cells(fromPdf)).containsExactlyElementsOf(cells(fromWord));
	}

	@Test
	void aDateCellAtTheBottomOfItsBlockGivesTheDateToEveryRowOfTheBlock() throws IOException {
		List<OfflineRoutineReader.RawRow> rows = OfflineRoutineReader.read(resource(DECEMBER_PDF)).rows();

		assertThat(topicsOn(rows, "18-12-2026")).containsExactly("Penal Code Lecture-09", "Limitation Act Lecture-06");
		assertThat(topicsOn(rows, "19-12-2026")).containsExactly("Penal Code Lecture-10", "Limitation Act Lecture-06");
		assertThat(topicsOn(rows, "05-12-2026")).containsExactly("Limitation Act Lecture-01", "Penal Code Lecture-01");
		assertThat(topicsOn(rows, "30-12-2026")).hasSize(1);
	}

	private static List<String> cells(List<OfflineRoutineReader.RawRow> rows) {
		return rows.stream().map(row -> String.join(" | ", row.date(), row.day(), row.subject(), row.topic(), row.time())).toList();
	}

	private static List<String> topicsOn(List<OfflineRoutineReader.RawRow> rows, String date) {
		return rows.stream().filter(row -> date.equals(row.date())).map(row -> row.subject() + " " + row.topic()).toList();
	}

	@Test
	void aWordFileIsRecognisedByItsContentAndAnOldDocByItsMagicBytes() throws IOException {
		assertThat(OfflineRoutineDocx.isDocx(resource(DECEMBER_DOCX))).isTrue();
		assertThat(OfflineRoutineDocx.isDocx(resource(DECEMBER_PDF))).isFalse();
		assertThat(OfflineRoutineDocx.isOldDoc(resource(DECEMBER_PDF))).isFalse();
		byte[] oldDoc = { (byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1, 0x1A, (byte) 0xE1, 0, 0 };
		assertThat(OfflineRoutineDocx.isOldDoc(oldDoc)).isTrue();
		assertThat(OfflineRoutineDocx.isDocx(oldDoc)).isFalse();
	}

	@Test
	void aTableWithABanglaCellIsRefusedWithTheSaveAsPdfMessage() throws IOException {
		byte[] docx = wordFile(new String[][] {
				{ "Date", "Day", "Subject", "Topics", "Time" },
				{ "05-12-2026", "Saturday", "বিজেএস", "Lecture-01", "3.45PM- 4.45PM" } });

		ApiException error = catchThrowableOfType(() -> OfflineRoutineDocx.toPdf(docx, "BJS Foundation"), ApiException.class);

		assertThat(error).isNotNull();
		assertThat(error.details().toString()).contains("for example Bangla in the table").contains("Save it as PDF");
	}

	@Test
	void aWordFileWithoutAMatchingTableIsRefusedWithTheFormatMessage() throws IOException {
		byte[] docx = wordFile(new String[][] { { "Name", "Amount" }, { "Rahim", "100" } });

		ApiException error = catchThrowableOfType(() -> OfflineRoutineDocx.toPdf(docx, "BJS Foundation"), ApiException.class);

		assertThat(error).isNotNull();
		assertThat(error.getMessage()).isEqualTo(OfflineRoutineReader.FORMAT_MESSAGE);
	}

	/** The body rows of the first table of a .docx that have any text in them: the rows the routine should read. */
	private static int nonBlankBodyRows(byte[] docx) throws IOException {
		try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(docx))) {
			XWPFTable table = document.getTables().get(0);
			int count = 0;
			for (XWPFTableRow row : table.getRows().subList(1, table.getRows().size())) {
				if (row.getTableCells().stream().anyMatch(cell -> !cell.getText().isBlank())) {
					count++;
				}
			}
			return count;
		}
	}

	/** A small .docx with one table, made here: the first row is the header, the cells are given row by row. */
	private static byte[] wordFile(String[][] cells) throws IOException {
		try (XWPFDocument document = new XWPFDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			document.createParagraph().createRun().setText("Routine");
			XWPFTable table = document.createTable(cells.length, cells[0].length);
			for (int row = 0; row < cells.length; row++) {
				for (int column = 0; column < cells[row].length; column++) {
					table.getRow(row).getCell(column).setText(cells[row][column]);
				}
			}
			document.write(out);
			return out.toByteArray();
		}
	}

	private static byte[] resource(String name) throws IOException {
		return new ClassPathResource(name).getInputStream().readAllBytes();
	}

}
