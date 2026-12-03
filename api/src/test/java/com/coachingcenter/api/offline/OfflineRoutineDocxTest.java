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
