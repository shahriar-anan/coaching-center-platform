package com.coachingcenter.api.offline;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/**
 * The class-routine PDF reader on the real routine PDFs, without a database (4 Dec 2026): a date cell that spans several rows has its text at
 * the top, the middle or the bottom of its block, and the reader gives the date to the rows inside the block that the table rules enclose.
 */
class OfflineRoutineReaderTest {

	private static final String NOVEMBER = "fixtures/routine/20th BJS Foundation Batch- NOVEMBER.pdf";

	/**
	 * The November PDF has a Friday of two morning classes: Constitution Lecture-08 at 9:00 and Contract Act Lecture-05 at 10:35, under 13
	 * November. The reader used to give the 9:00 class to 11 November (Wednesday), a day that has only Hindu Law Lecture-03 in the evening.
	 */
	@Test
	void theFridayMorningPairOfTheNovemberPdfStaysTogetherUnder13November() throws IOException {
		List<OfflineRoutineReader.RawRow> rows = OfflineRoutineReader.read(resource(NOVEMBER)).rows();

		assertThat(on(rows, "13-11-2026")).containsExactly("Constitution Lecture-08", "Contract Act Lecture-05");
		assertThat(on(rows, "11-11-2026")).containsExactly("Hindu Law Lecture-03");
		assertThat(on(rows, "14-11-2026")).containsExactly("Constitution Lecture-09", "Contract Act Lecture-06");
		assertThat(rows).hasSize(43);
	}

	private static List<String> on(List<OfflineRoutineReader.RawRow> rows, String date) {
		return rows.stream().filter(row -> date.equals(row.date())).map(row -> row.subject() + " " + row.topic()).toList();
	}

	private static byte[] resource(String path) throws IOException {
		return new ClassPathResource(path).getInputStream().readAllBytes();
	}

}
