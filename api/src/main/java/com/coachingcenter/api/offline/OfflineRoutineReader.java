package com.coachingcenter.api.offline;

import java.awt.geom.Point2D;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.contentstream.PDFGraphicsStreamEngine;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.graphics.image.PDImage;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.springframework.http.HttpStatus;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;

/**
 * Reads the table of a batch routine PDF with the position of every glyph (plan section 5, steps 1 and 2).
 *
 * <p>The header row sets the column ranges: each column is the span between the midpoints of the neighbouring header labels. The header
 * needs Date, Day, Subject, Topics (or Lecture) and Time; the Instructor column is optional (4 Dec 2026), and a routine without it has
 * no names to paint out. Text is grouped into lines by height and into runs by gaps. A run that crosses a column boundary is
 * a merged cell and is kept whole. A row starts at a content line (any column but Date and Day) that is not a second line of the row
 * above. A date or day belongs to the row that starts above it, and a day belongs to the nearest date of its page block; a date cell
 * that spans several rows is carried down to the rows under it.
 *
 * <p>Where the table has horizontal rules, a date or day belongs to the rows inside the block that the rules above and below it enclose (4 Dec
 * 2026): a date cell that spans two rows can have its text at the top, the middle or the bottom of the block. Without such rules (none on the
 * page, or none across the Date column) the rule above applies.
 *
 * <p>The reader also returns the geometry of each row (its cell in the Instructor column and the name boxes inside it), which the
 * student copy uses to paint the names out. It never changes or saves anything.
 */
final class OfflineRoutineReader {

	static final String FORMAT_MESSAGE = "This PDF does not match the routine format.";

	static final int DATE = 0;

	static final int DAY = 1;

	static final int SUBJECT = 2;

	static final int INSTRUCTOR = 3;

	static final int TOPICS = 4;

	static final int TIME = 5;

	/** Text lines within this height of each other are one line. */
	private static final float LINE_TOLERANCE = 1.5f;

	/**
	 * Glyphs this close in height are one line when grouping them into runs. Superscripts ("rd" and "th" in "3rd") sit about four points
	 * above the baseline; a wider window keeps them in the same run, and the rows are 13 points or more apart, so no two rows merge.
	 */
	private static final float LINE_CLUSTER = 6f;

	/** A gap wider than this ends a run of text. */
	private static final float RUN_GAP = 4f;

	/** A gap wider than this, inside a run, is a space. */
	private static final float WORD_GAP = 1f;

	/** A content line this far below the first line of the row above starts a new row; a closer one is that row's second line. */
	private static final float ROW_BREAK = 20f;

	/** A run may sit this close to a column boundary without crossing it. */
	private static final float EDGE = 3f;

	/** A date or day this far above a row's top still belongs to that row (tolerance for the text's baseline). */
	private static final float ROW_SLACK = 3f;

	/** The rule above a row lies 11.8 points above its first baseline; the cell starts 1 point below that. */
	private static final float CELL_ABOVE = 10.8f;

	/** The rule below a row lies 11.8 points above the next row's first baseline; the cell ends 1 point above it. */
	private static final float CELL_BELOW = 12.8f;

	/** The last row of a page has no next row to measure from: its bottom rule lies this far below its first baseline. */
	private static final float LAST_ONE_LINE = 16.4f;

	private static final float LAST_TWO_LINES = 44f;

	/** A table rule is a line or a filled rectangle at most this thick, at least this long (points). */
	private static final float RULE_THICKNESS = 1.5f;

	private static final float RULE_LENGTH = 20f;

	/** Text of 12 points, measured from its baseline. */
	private static final float NAME_ASCENT = 10f;

	private static final float NAME_DESCENT = 4f;

	private static final float NAME_PAD = 2f;

	private OfflineRoutineReader() {
	}

	/** A horizontal table rule on a page: from x0 to x1 at height y (top-left origin, points). */
	record Rule(int page, float x0, float x1, float y) {
	}

	/** A run of text in one line, with its place on the page (top-left origin, points). */
	record Run(int page, float x0, float x1, float y, String text) {

		float centre() {
			return (x0 + x1) / 2;
		}

	}

	/** A rectangle on a page, measured in points from the top-left corner. */
	record Rect(float x0, float y0, float x1, float y1) {
	}

	/**
	 * One table row as the page shows it. {@code date} and {@code day} are carried down from the block above when the row has none.
	 * {@code cell} is the row's Instructor cell, or null when the cell is part of a merged cell that carries other text or when the routine
	 * has no Instructor column; {@code names} are the boxes of the text in that cell.
	 */
	record RawRow(int page, String date, String day, String time, String subject, String topic, String instructor, Rect cell,
			List<Rect> names) {
	}

	/**
	 * The rows of a routine, in reading order, with the page count. {@code exams} is true for an exam batch's routine (17 Nov): a table of
	 * Exam, Date, Exam Topics and Time, one exam per row, with no instructor and usually no time.
	 */
	record Parsed(int pageCount, List<RawRow> rows, boolean exams) {

		Parsed(int pageCount, List<RawRow> rows) {
			this(pageCount, rows, false);
		}

	}

	/** Reads the routine. A file that is not a PDF, or has no header row, or no rows, is refused and nothing is kept. */
	static Parsed read(byte[] bytes) {
		List<Glyph> glyphs = new ArrayList<>();
		List<Rule> rules = new ArrayList<>();
		int pages;
		try (PDDocument document = Loader.loadPDF(bytes)) {
			pages = document.getNumberOfPages();
			PDFTextStripper stripper = new PDFTextStripper() {
				@Override
				protected void writeString(String text, List<TextPosition> positions) {
					int page = getCurrentPageNo();
					for (TextPosition position : positions) {
						String unicode = position.getUnicode();
						if (unicode == null || unicode.isBlank()) {
							continue;
						}
						float x = position.getXDirAdj();
						glyphs.add(new Glyph(page, x, x + position.getWidthDirAdj(), position.getYDirAdj(), unicode));
					}
				}
			};
			stripper.setStartPage(1);
			stripper.setEndPage(pages);
			stripper.getText(document);
			rules.addAll(rules(document));
		}
		catch (IOException | RuntimeException exception) {
			throw format();
		}
		List<Run> runs = runs(glyphs);
		Header header = header(runs);
		if (header == null) {
			// 17 Nov: an exam batch's routine has its own table. It is tried when the class routine's header is not there.
			List<RawRow> exams = examRows(runs);
			if (exams.isEmpty()) {
				throw format();
			}
			return new Parsed(pages, exams, true);
		}
		List<Row> rows = rows(runs, header, rules);
		if (rows.isEmpty()) {
			throw format();
		}
		return new Parsed(pages, finish(rows, header));
	}

	/** The rows of a routine: the header's column bounds, and the table body below it. */
	private static final class Header {

		final int page;

		final float y;

		/** The logical column (DATE, DAY, ...) of each label found, in position order: five or six of them. */
		final int[] columns;

		/** The midpoints between the label centres: bounds[i] separates columns[i] from columns[i + 1]. */
		final float[] bounds;

		Header(int page, float y, int[] columns, float[] centres) {
			this.page = page;
			this.y = y;
			this.columns = columns;
			this.bounds = new float[columns.length - 1];
			for (int i = 0; i < bounds.length; i++) {
				bounds[i] = (centres[i] + centres[i + 1]) / 2;
			}
		}

		/** The logical column of a position. */
		int column(float x) {
			for (int i = 0; i < bounds.length; i++) {
				if (x < bounds[i]) {
					return columns[i];
				}
			}
			return columns[bounds.length];
		}

		boolean hasInstructor() {
			return position(INSTRUCTOR) >= 0;
		}

		/** The left edge of the Instructor column. Only meaningful when {@link #hasInstructor()}. */
		float instructorLeft() {
			return bounds[position(INSTRUCTOR) - 1];
		}

		/** The right edge of the Instructor column. Only meaningful when {@link #hasInstructor()}. */
		float instructorRight() {
			return bounds[position(INSTRUCTOR)];
		}

		private int position(int column) {
			for (int i = 0; i < columns.length; i++) {
				if (columns[i] == column) {
					return i;
				}
			}
			return -1;
		}

		/** A run that reaches over a column boundary (a merged cell). */
		boolean spans(Run run) {
			for (float bound : bounds) {
				if (run.x0() < bound - EDGE && run.x1() > bound + EDGE) {
					return true;
				}
			}
			return false;
		}

		boolean isBody(Run run) {
			return run.page() > page || run.page() == page && run.y() > y + LINE_TOLERANCE;
		}

	}

	/** A row while it is being read: its first line's height and its text by column. */
	private static final class Row {

		final int page;

		final float top;

		final List<Run> subject = new ArrayList<>();

		final List<Run> instructor = new ArrayList<>();

		final List<Run> topics = new ArrayList<>();

		final List<Run> time = new ArrayList<>();

		final List<Run> spans = new ArrayList<>();

		final List<Run> dates = new ArrayList<>();

		final List<Run> days = new ArrayList<>();

		Row(int page, float top) {
			this.page = page;
			this.top = top;
		}

		boolean twoLines() {
			return time.stream().map(Run::y).distinct().count() > 1;
		}

	}

	private record Glyph(int page, float x0, float x1, float y, String text) {
	}

	/** Groups the glyphs into lines (by height), then the lines into runs (by gaps). Runs come in reading order. */
	private static List<Run> runs(List<Glyph> glyphs) {
		List<Glyph> sorted = new ArrayList<>(glyphs);
		sorted.sort(Comparator.comparingInt(Glyph::page).thenComparingDouble(Glyph::y).thenComparingDouble(Glyph::x0));
		List<Run> runs = new ArrayList<>();
		int start = 0;
		while (start < sorted.size()) {
			Glyph first = sorted.get(start);
			int end = start;
			while (end < sorted.size() && sorted.get(end).page() == first.page() && Math.abs(sorted.get(end).y() - first.y()) <= LINE_CLUSTER) {
				end++;
			}
			List<Glyph> line = new ArrayList<>(sorted.subList(start, end));
			line.sort(Comparator.comparingDouble(Glyph::x0));
			runs.addAll(runsOfLine(line));
			start = end;
		}
		return runs;
	}

	private static List<Run> runsOfLine(List<Glyph> line) {
		List<Run> runs = new ArrayList<>();
		if (line.isEmpty()) {
			return runs;
		}
		Glyph first = line.get(0);
		StringBuilder text = new StringBuilder();
		float x0 = 0;
		float x1 = 0;
		Glyph previous = null;
		for (Glyph glyph : line) {
			if (previous == null || glyph.x0() - previous.x1() > RUN_GAP) {
				if (previous != null) {
					runs.add(new Run(first.page(), x0, x1, first.y(), text.toString().trim()));
				}
				text = new StringBuilder(glyph.text());
				x0 = glyph.x0();
				x1 = glyph.x1();
			}
			else {
				if (glyph.x0() - previous.x1() > WORD_GAP) {
					text.append(' ');
				}
				text.append(glyph.text());
				x1 = Math.max(x1, glyph.x1());
			}
			previous = glyph;
		}
		runs.add(new Run(first.page(), x0, x1, first.y(), text.toString().trim()));
		return runs;
	}

	/** An exam's label in the Exam column: "Exam-01", "Exam 1" and the like. */
	private static final java.util.regex.Pattern EXAM_LABEL = java.util.regex.Pattern.compile("(?i)^exam\\s*-?\\s*(\\d{1,3})$");

	private static final java.util.regex.Pattern EXAM_DATE = java.util.regex.Pattern.compile("\\d{1,2}[-/]\\d{1,2}[-/]\\d{4}");

	private static final java.util.regex.Pattern WEEKDAY = java.util.regex.Pattern.compile(
			"(?i)^(saturday|sunday|monday|tuesday|wednesday|thursday|friday)$");

	/** A date or a weekday belongs to the exam whose label is this close above or below it on the page (a row is at most a page tall). */
	private static final float EXAM_REACH = 400f;

	/**
	 * The rows of an exam batch's routine (17 Nov). Every page repeats the header (Exam, Date, Exam Topics, Time); the Exam column holds
	 * one label per exam, and the Date column the exam's date with its weekday under it. Each label is a row; a date or weekday belongs
	 * to the label nearest to it on its page, as the label sits in the middle of its row. The topics are not read: the PDF's Bangla does
	 * not come out as the text it shows, and students read the topics on the routine PDF. Empty when the table is not there.
	 */
	private static List<RawRow> examRows(List<Run> runs) {
		java.util.Map<Integer, float[]> columns = new java.util.HashMap<>();
		for (Run exam : runs) {
			if (!"exam".equals(exam.text().toLowerCase(Locale.ROOT).trim()) || columns.containsKey(exam.page())) {
				continue;
			}
			Run date = null;
			Run topics = null;
			Run time = null;
			for (Run run : runs) {
				if (run.page() != exam.page() || Math.abs(run.y() - exam.y()) > LINE_TOLERANCE) {
					continue;
				}
				String key = run.text().toLowerCase(Locale.ROOT).replaceAll("\\s", "");
				if (key.equals("date")) {
					date = run;
				}
				else if (key.equals("examtopics") || key.equals("topics")) {
					topics = run;
				}
				else if (key.equals("time")) {
					time = run;
				}
			}
			if (date != null && topics != null && time != null && exam.centre() < date.centre() && date.centre() < topics.centre()) {
				// The bounds of the Exam and Date columns, and the header's height.
				columns.put(exam.page(), new float[] { (exam.centre() + date.centre()) / 2, (date.centre() + topics.centre()) / 2, exam.y() });
			}
		}
		if (columns.isEmpty()) {
			return List.of();
		}
		List<Run> labels = new ArrayList<>();
		List<Run> dates = new ArrayList<>();
		List<Run> days = new ArrayList<>();
		for (Run run : runs) {
			float[] column = columns.get(run.page());
			if (column == null || run.y() <= column[2] + LINE_TOLERANCE) {
				continue;
			}
			String text = run.text().trim();
			if (run.x1() <= column[0] + EDGE && EXAM_LABEL.matcher(text).matches()) {
				labels.add(run);
			}
			else if (run.x0() >= column[0] - EDGE && run.x1() <= column[1] + EDGE) {
				java.util.regex.Matcher found = EXAM_DATE.matcher(text);
				if (found.find()) {
					dates.add(new Run(run.page(), run.x0(), run.x1(), run.y(), found.group()));
				}
				else if (WEEKDAY.matcher(text).matches()) {
					days.add(run);
				}
			}
		}
		List<RawRow> rows = new ArrayList<>();
		for (Run label : labels) {
			Run date = nearest(label, dates, labels);
			Run day = nearest(label, days, labels);
			java.util.regex.Matcher number = EXAM_LABEL.matcher(label.text().trim());
			String name = number.matches() ? String.format("Exam-%02d", Integer.parseInt(number.group(1))) : label.text().trim();
			rows.add(new RawRow(label.page(), date == null ? null : date.text(), day == null ? null : day.text(), "", name, null, "", null,
					List.of()));
		}
		return rows;
	}

	/** The run of {@code candidates} on the label's page whose nearest label is this one, the closest of those; null when none. */
	private static Run nearest(Run label, List<Run> candidates, List<Run> labels) {
		Run best = null;
		float bestGap = Float.MAX_VALUE;
		for (Run candidate : candidates) {
			if (candidate.page() != label.page()) {
				continue;
			}
			float gap = Math.abs(candidate.y() - label.y());
			if (gap > EXAM_REACH || gap >= bestGap) {
				continue;
			}
			boolean closerToAnother = false;
			for (Run other : labels) {
				if (other != label && other.page() == label.page() && Math.abs(candidate.y() - other.y()) < gap) {
					closerToAnother = true;
					break;
				}
			}
			if (!closerToAnother) {
				best = candidate;
				bestGap = gap;
			}
		}
		return best;
	}

	/**
	 * The header line: the labels Date, Day, Subject, Topics and Time on one line, in order, with Instructor when it is there too. Null when
	 * no such line exists.
	 */
	private static Header header(List<Run> runs) {
		for (Run date : runs) {
			if (labelOf(date.text()) != DATE) {
				continue;
			}
			Run[] found = new Run[6];
			found[DATE] = date;
			for (Run run : runs) {
				int label = labelOf(run.text());
				if (label < 0 || run.page() != date.page() || Math.abs(run.y() - date.y()) > LINE_TOLERANCE || found[label] != null) {
					continue;
				}
				found[label] = run;
			}
			if (found[DAY] == null || found[SUBJECT] == null || found[TOPICS] == null || found[TIME] == null) {
				continue;
			}
			List<Integer> columns = new ArrayList<>();
			for (int label = 0; label < found.length; label++) {
				if (found[label] != null) {
					columns.add(label);
				}
			}
			// Left to right by position: the logical columns must come in the same order, and no two labels share a centre.
			columns.sort(Comparator.comparingDouble(column -> found[column].centre()));
			float[] centres = new float[columns.size()];
			int[] order = new int[columns.size()];
			for (int i = 0; i < columns.size(); i++) {
				order[i] = columns.get(i);
				centres[i] = found[order[i]].centre();
				if (i > 0 && (centres[i] <= centres[i - 1] || order[i] < order[i - 1])) {
					return null;
				}
			}
			return new Header(date.page(), date.y(), order, centres);
		}
		return null;
	}

	static int labelOf(String text) {
		String key = text.toLowerCase(Locale.ROOT).replaceAll("\\s", "");
		return switch (key) {
			case "date" -> DATE;
			case "day" -> DAY;
			case "subject" -> SUBJECT;
			case "instructor" -> INSTRUCTOR;
			case "topics", "topic", "lecture", "lectures" -> TOPICS;
			case "time" -> TIME;
			default -> -1;
		};
	}

	private static List<Row> rows(List<Run> runs, Header header, List<Rule> rules) {
		List<Row> rows = new ArrayList<>();
		List<Run> dateRuns = new ArrayList<>();
		List<Run> dayRuns = new ArrayList<>();
		Row current = null;
		for (Run run : runs) {
			if (!header.isBody(run)) {
				continue;
			}
			boolean span = header.spans(run);
			int column = span ? -1 : header.column(run.centre());
			if (!span && column == DATE) {
				dateRuns.add(run);
				continue;
			}
			if (!span && column == DAY) {
				dayRuns.add(run);
				continue;
			}
			if (current == null || current.page != run.page() || run.y() >= current.top + ROW_BREAK) {
				current = new Row(run.page(), run.y());
				rows.add(current);
			}
			if (span) {
				current.spans.add(run);
			}
			else if (column == SUBJECT) {
				current.subject.add(run);
			}
			else if (column == INSTRUCTOR) {
				current.instructor.add(run);
			}
			else if (column == TOPICS) {
				current.topics.add(run);
			}
			else {
				current.time.add(run);
			}
		}
		for (Run run : dateRuns) {
			Row row = blockRow(rows, rules, run, dateRuns);
			if (row == null) {
				row = rowAbove(rows, run);
			}
			if (row != null) {
				row.dates.add(run);
			}
		}
		for (Run run : dayRuns) {
			Row row = blockRow(rows, rules, run, dayRuns);
			if (row == null) {
				row = dayRow(rows, dateRuns, run);
			}
			if (row != null) {
				row.days.add(run);
			}
		}
		return rows;
	}

	/**
	 * The first row inside the block that the table rules around a date or day enclose: the nearest rule at or above the text and the nearest
	 * one below it, among the rules that run across the text's column. Null when the page has no such pair of rules, when no row lies between
	 * them, or when the block holds more than one date (or day): a table that does not draw a rule between every block would put several
	 * dates in one block, so the caller falls back to the row above.
	 */
	private static Row blockRow(List<Row> rows, List<Rule> rules, Run run, List<Run> sameKind) {
		float centre = run.centre();
		Float above = null;
		Float below = null;
		for (Rule rule : rules) {
			if (rule.page() != run.page() || rule.x0() > centre || rule.x1() < centre) {
				continue;
			}
			if (rule.y() <= run.y() + ROW_SLACK) {
				if (above == null || rule.y() > above) {
					above = rule.y();
				}
			}
			else if (below == null || rule.y() < below) {
				below = rule.y();
			}
		}
		if (above == null || below == null) {
			return null;
		}
		for (Run other : sameKind) {
			if (other != run && other.page() == run.page() && other.y() + ROW_SLACK >= above && other.y() < below) {
				return null;
			}
		}
		Row first = null;
		for (Row row : rows) {
			if (row.page == run.page() && row.top > above - ROW_SLACK && row.top < below && (first == null || row.top < first.top)) {
				first = row;
			}
		}
		return first;
	}

	/** The horizontal rules of every page. A page that cannot be read for its graphics gives none, and its rows use the fallback. */
	private static List<Rule> rules(PDDocument document) {
		List<Rule> rules = new ArrayList<>();
		for (int index = 0; index < document.getNumberOfPages(); index++) {
			PDPage page = document.getPage(index);
			if (page.getRotation() != 0) {
				continue;
			}
			try {
				new RuleCollector(page, index + 1, rules).processPage(page);
			}
			catch (IOException | RuntimeException exception) {
				// The page's text is still read; only the block rule is lost.
			}
		}
		return rules;
	}

	/** Collects the horizontal lines and thin rectangles a page draws: Word draws a table's borders as either. */
	private static final class RuleCollector extends PDFGraphicsStreamEngine {

		private final int pageNumber;

		private final float pageTop;

		private final List<Rule> rules;

		private final List<float[]> rectangles = new ArrayList<>();

		private final List<float[]> lines = new ArrayList<>();

		private Point2D current = new Point2D.Float();

		RuleCollector(PDPage page, int pageNumber, List<Rule> rules) {
			super(page);
			this.pageNumber = pageNumber;
			this.pageTop = page.getCropBox().getUpperRightY();
			this.rules = rules;
		}

		@Override
		public void appendRectangle(Point2D p0, Point2D p1, Point2D p2, Point2D p3) {
			rectangles.add(new float[] { (float) Math.min(p0.getX(), p2.getX()), (float) Math.max(p0.getX(), p2.getX()),
					(float) Math.min(p0.getY(), p2.getY()), (float) Math.max(p0.getY(), p2.getY()) });
		}

		@Override
		public void moveTo(float x, float y) {
			current = new Point2D.Float(x, y);
		}

		@Override
		public void lineTo(float x, float y) {
			lines.add(new float[] { (float) current.getX(), (float) current.getY(), x, y });
			current = new Point2D.Float(x, y);
		}

		@Override
		public void curveTo(float x1, float y1, float x2, float y2, float x3, float y3) {
			current = new Point2D.Float(x3, y3);
		}

		@Override
		public Point2D getCurrentPoint() {
			return current;
		}

		@Override
		public void closePath() {
		}

		@Override
		public void endPath() {
			clear();
		}

		@Override
		public void strokePath() {
			for (float[] line : lines) {
				if (Math.abs(line[1] - line[3]) <= RULE_THICKNESS / 3 && Math.abs(line[0] - line[2]) >= RULE_LENGTH) {
					add(Math.min(line[0], line[2]), Math.max(line[0], line[2]), line[1]);
				}
			}
			for (float[] rectangle : rectangles) {
				if (rectangle[1] - rectangle[0] >= RULE_LENGTH) {
					add(rectangle[0], rectangle[1], rectangle[2]);
					add(rectangle[0], rectangle[1], rectangle[3]);
				}
			}
			clear();
		}

		@Override
		public void fillPath(int windingRule) {
			for (float[] rectangle : rectangles) {
				if (rectangle[3] - rectangle[2] <= RULE_THICKNESS && rectangle[1] - rectangle[0] >= RULE_LENGTH) {
					add(rectangle[0], rectangle[1], (rectangle[2] + rectangle[3]) / 2);
				}
			}
			clear();
		}

		@Override
		public void fillAndStrokePath(int windingRule) {
			List<float[]> keptRectangles = new ArrayList<>(rectangles);
			List<float[]> keptLines = new ArrayList<>(lines);
			fillPath(windingRule);
			rectangles.addAll(keptRectangles);
			lines.addAll(keptLines);
			strokePath();
		}

		@Override
		public void clip(int windingRule) {
		}

		@Override
		public void drawImage(PDImage image) {
		}

		@Override
		public void shadingFill(COSName shadingName) {
		}

		private void add(float x0, float x1, float y) {
			rules.add(new Rule(pageNumber, x0, x1, pageTop - y));
		}

		private void clear() {
			rectangles.clear();
			lines.clear();
		}

	}

	/** The row a date or day line belongs to: the last row of its page whose first line is at or above it. */
	private static Row rowAbove(List<Row> rows, Run run) {
		Row found = null;
		for (Row row : rows) {
			if (row.page == run.page() && row.top <= run.y() + ROW_SLACK) {
				found = row;
			}
		}
		if (found == null) {
			for (Row row : rows) {
				if (row.page == run.page()) {
					return row;
				}
			}
		}
		return found;
	}

	/** A day belongs to the block of the nearest date on its page, so a day on the second row of a block joins its date. */
	private static Row dayRow(List<Row> rows, List<Run> dateRuns, Run day) {
		Run nearest = null;
		for (Run date : dateRuns) {
			if (date.page() == day.page() && (nearest == null || Math.abs(date.y() - day.y()) < Math.abs(nearest.y() - day.y()))) {
				nearest = date;
			}
		}
		if (nearest != null && Math.abs(nearest.y() - day.y()) <= ROW_BREAK) {
			return rowAbove(rows, nearest);
		}
		return rowAbove(rows, day);
	}

	private static List<OfflineRoutineReader.RawRow> finish(List<Row> rows, Header header) {
		List<RawRow> raw = new ArrayList<>();
		String carriedDate = null;
		String carriedDay = null;
		for (int index = 0; index < rows.size(); index++) {
			Row row = rows.get(index);
			Row next = index + 1 < rows.size() && rows.get(index + 1).page == row.page ? rows.get(index + 1) : null;
			float bandTop = row.top - CELL_ABOVE;
			float bandBottom = next != null ? next.top - CELL_BELOW : row.top + (row.twoLines() ? LAST_TWO_LINES : LAST_ONE_LINE) - 1f;
			String date = compact(join(row.dates));
			String day = compact(join(row.days));
			if (date.isEmpty()) {
				date = carriedDate == null ? "" : carriedDate;
				if (day.isEmpty() && carriedDay != null) {
					day = carriedDay;
				}
			}
			if (!date.isEmpty()) {
				carriedDate = date;
			}
			if (!day.isEmpty()) {
				carriedDay = day;
			}
			// Without an Instructor column there is no cell to paint: the student copy leaves the row as it is.
			boolean instructor = header.hasInstructor();
			boolean merged = !instructor
					|| row.spans.stream().anyMatch(run -> run.x0() < header.instructorRight() && run.x1() > header.instructorLeft());
			Rect cell = merged ? null : new Rect(header.instructorLeft() + 1.5f, bandTop, header.instructorRight() - 1.5f, bandBottom);
			List<Rect> names = new ArrayList<>();
			if (!merged) {
				for (Run run : row.instructor) {
					names.add(new Rect(run.x0() - NAME_PAD, run.y() - NAME_ASCENT, run.x1() + NAME_PAD, run.y() + NAME_DESCENT));
				}
			}
			String topic = join(row.topics);
			if (!row.spans.isEmpty()) {
				topic = (topic + " " + join(row.spans)).trim();
			}
			raw.add(new RawRow(row.page, date, day, compact(join(row.time)), join(row.subject), topic, join(row.instructor), cell, names));
		}
		return raw;
	}

	/** The text of runs in reading order, one space between runs. */
	private static String join(List<Run> runs) {
		List<Run> ordered = new ArrayList<>(runs);
		ordered.sort(Comparator.comparingDouble(Run::y).thenComparingDouble(Run::x0));
		StringBuilder text = new StringBuilder();
		for (Run run : ordered) {
			if (!text.isEmpty()) {
				text.append(' ');
			}
			text.append(run.text());
		}
		return text.toString().replaceAll("\\s+", " ").trim();
	}

	/** Text with every space removed: a date "25-10- 2026", a day "Frid ay" and a time "9.00AM- 10.20AM" are one value each. */
	private static String compact(String text) {
		return text.replaceAll("\\s", "");
	}

	static ApiException format() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, FORMAT_MESSAGE);
	}

}
