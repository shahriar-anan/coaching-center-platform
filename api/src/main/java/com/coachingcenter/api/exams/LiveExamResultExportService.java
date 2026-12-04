package com.coachingcenter.api.exams;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.auth.Role;
import com.coachingcenter.api.auth.permission.CurrentActor;
import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.users.StudentProfile;
import com.coachingcenter.api.users.StudentProfileRepository;

/**
 * Admin result lists (Master Admin and System Admin only). Four views of one exam: {@code live} (every live participant, ranked
 * where the result is final), {@code retaken} (every attempt that is not a live one, with the student's live result beside it),
 * {@code passed} and {@code failed} (live attempts only, unranked). Student pages and {@link LiveExamLeaderboardService} are not
 * changed by this class. A result is final once an MCQ attempt is submitted, a written paper is released, or a no-submit zero.
 */
@Service
public class LiveExamResultExportService {

	public static final String VIEW_LIVE = "live";

	public static final String VIEW_RETAKEN = "retaken";

	public static final String VIEW_PASSED = "passed";

	public static final String VIEW_FAILED = "failed";

	public static final String TAG_PASS = "PASS";

	public static final String TAG_FAIL = "FAIL";

	/** Submitted, but a written paper is not released yet. Shows no score and no rank. */
	public static final String TAG_AWAITING = "AWAITING";

	/** Sitting, not yet submitted. Shows no score and no rank. */
	public static final String TAG_IN_PROGRESS = "IN_PROGRESS";

	private static final Set<String> VIEWS = Set.of(VIEW_LIVE, VIEW_RETAKEN, VIEW_PASSED, VIEW_FAILED);

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter DOWNLOADED = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

	private static final DateTimeFormatter FILE_DATE = DateTimeFormatter.ofPattern("yyyy-MM-dd");

	/** Ranked order: higher score first, then earlier submit, then name. Used for final rows of the live view only. */
	private static final Comparator<Entry> FINAL_ORDER = Comparator.<Entry, BigDecimal>comparing(Entry::score,
			Comparator.reverseOrder())
		.thenComparing(e -> e.attempt().getSubmittedAt(), Comparator.nullsLast(Comparator.<Instant>naturalOrder()))
		.thenComparing(Entry::name);

	private static final Comparator<Entry> BY_NAME = Comparator.comparing(Entry::name)
		.thenComparingInt(e -> e.attempt().getAttemptNo());

	private final LiveExamRepository exams;

	private final LiveExamParticipantRepository participants;

	private final LiveExamQuestionRepository questions;

	private final StudentProfileRepository students;

	private final McqAttemptSnapshot snapshots;

	private final Clock clock;

	public LiveExamResultExportService(LiveExamRepository exams, LiveExamParticipantRepository participants,
			LiveExamQuestionRepository questions, StudentProfileRepository students, McqAttemptSnapshot snapshots, Clock clock) {
		this.exams = exams;
		this.participants = participants;
		this.questions = questions;
		this.students = students;
		this.snapshots = snapshots;
		this.clock = clock;
	}

	/** One view of the exam's results. Role is checked first, then the view name, then the exam. */
	@Transactional(readOnly = true)
	public Export export(UUID examId, CurrentActor actor, String view) {
		if (actor.role() != Role.MASTER_ADMIN && actor.role() != Role.SYSTEM_ADMIN) {
			throw new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "Access is denied.");
		}
		String key = view == null ? "" : view.trim().toLowerCase(Locale.ROOT);
		if (!VIEWS.contains(key)) {
			throw new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
		}
		LiveExam exam = exams.findByIdAndDeletedAtIsNull(examId).orElseThrow(this::notFound);
		List<LiveExamParticipant> all = participants.findByExamIdAndDeletedAtIsNull(examId);
		Map<UUID, StudentProfile> profiles = profiles(all);
		int liveMaximum = liveMaximum(exam);
		List<Entry> entries = all.stream()
			.map(p -> entry(exam, p, liveMaximum, profiles.get(p.getStudentId())))
			.toList();
		List<Entry> board = entries.stream().filter(e -> isBoardKind(e.attempt())).toList();
		Map<UUID, Entry> liveByStudent = new HashMap<>();
		board.stream()
			.sorted(Comparator.comparingInt(e -> e.attempt().getAttemptNo()))
			.forEach(e -> liveByStudent.putIfAbsent(e.attempt().getStudentId(), e));
		List<Row> rows = switch (key) {
			case VIEW_LIVE -> liveRows(board);
			case VIEW_PASSED -> plainRows(board.stream().filter(e -> TAG_PASS.equals(e.tag())).toList());
			case VIEW_FAILED -> plainRows(board.stream().filter(e -> TAG_FAIL.equals(e.tag())).toList());
			default -> retakenRows(entries.stream().filter(e -> !isBoardKind(e.attempt())).toList(), liveByStudent);
		};
		return new Export(examId, exam.getTitleEn(), exam.getTitleBn(), exam.getExamType(), key, clock.instant(), rows);
	}

	/** The file for an export as CSV: UTF-8 with a byte order mark, text cells guarded against formulas. */
	public ExportFile csv(Export export) {
		boolean ranked = VIEW_LIVE.equals(export.view());
		boolean retaken = VIEW_RETAKEN.equals(export.view());
		StringBuilder csv = new StringBuilder("﻿");
		line(csv, "Exam", text(title(export)));
		line(csv, "Type", LiveExam.WRITTEN.equals(export.examType()) ? "Written" : "MCQ");
		line(csv, "View", viewLabel(export.view()));
		line(csv, "Downloaded", DOWNLOADED.format(export.generatedAt().atZone(DHAKA)) + " (Dhaka time)");
		csv.append("\r\n");
		List<String> header = new ArrayList<>();
		if (ranked) {
			header.add("Rank");
		}
		header.addAll(Arrays.asList("Name", "Student code", "Attempt", "Attempt no", "Status", "Result", "Score", "Full marks",
				"Percent", "Submitted at"));
		if (retaken) {
			header.addAll(Arrays.asList("Live score", "Live full marks", "Live result"));
		}
		line(csv, header.toArray(String[]::new));
		if (export.rows().isEmpty()) {
			line(csv, "No results yet");
		}
		for (Row row : export.rows()) {
			List<String> cells = new ArrayList<>();
			if (ranked) {
				cells.add(row.rank() == null ? "" : String.valueOf(row.rank()));
			}
			cells.addAll(Arrays.asList(text(row.name()), text(row.studentCode()), kindLabel(row.attemptKind()),
					String.valueOf(row.attemptNo()), row.status(), tagLabel(row.tag()), num(row.score()),
					String.valueOf(row.maximum()), num(row.percent()), submitted(row.submittedAt())));
			if (retaken) {
				cells.addAll(Arrays.asList(num(row.liveScore()),
						row.liveMaximum() == null ? "" : String.valueOf(row.liveMaximum()), tagLabel(row.liveTag())));
			}
			line(csv, cells.toArray(String[]::new));
		}
		return new ExportFile(fileName(export, "csv"), csv.toString().getBytes(StandardCharsets.UTF_8));
	}

	/** The file for an export as PDF, landscape A4, with the embedded Bangla-capable font. */
	public ExportFile pdf(Export export) throws IOException {
		return new ExportFile(fileName(export, "pdf"), LiveExamResultPdf.render(export));
	}

	public static String viewLabel(String view) {
		return switch (view == null ? "" : view) {
			case VIEW_LIVE -> "Live board";
			case VIEW_RETAKEN -> "Retaken";
			case VIEW_PASSED -> "Passed";
			case VIEW_FAILED -> "Failed";
			default -> "";
		};
	}

	public static String tagLabel(String tag) {
		if (tag == null) {
			return "";
		}
		return switch (tag) {
			case TAG_PASS -> "Pass";
			case TAG_FAIL -> "Fail";
			case TAG_AWAITING -> "Awaiting result";
			case TAG_IN_PROGRESS -> "In progress";
			default -> "";
		};
	}

	public static String kindLabel(String kind) {
		if (kind == null) {
			return "";
		}
		return switch (kind) {
			case LiveExamParticipant.LIVE -> "Live";
			case LiveExamParticipant.ARCHIVED -> "Archived";
			case LiveExamParticipant.RETAKE -> "Retake";
			case LiveExamParticipant.PRACTICE -> "Practice";
			default -> kind;
		};
	}

	/** The English title, or the Bangla one when there is no English. */
	public static String title(Export export) {
		String english = export.titleEn();
		return english == null || english.isBlank() ? Objects.toString(export.titleBn(), "") : english;
	}

	private List<Row> liveRows(List<Entry> board) {
		List<Entry> finals = board.stream().filter(Entry::isFinal).sorted(FINAL_ORDER).toList();
		List<Row> rows = new ArrayList<>();
		int rank = 0;
		BigDecimal previous = null;
		for (int index = 0; index < finals.size(); index++) {
			Entry entry = finals.get(index);
			if (previous == null || entry.score().compareTo(previous) != 0) {
				rank = index + 1;
			}
			previous = entry.score();
			rows.add(row(entry, rank, null));
		}
		board.stream().filter(e -> !e.isFinal()).sorted(BY_NAME).forEach(e -> rows.add(row(e, null, null)));
		return rows;
	}

	private static List<Row> plainRows(List<Entry> entries) {
		return entries.stream().sorted(BY_NAME).map(e -> row(e, null, null)).toList();
	}

	private static List<Row> retakenRows(List<Entry> entries, Map<UUID, Entry> liveByStudent) {
		return entries.stream()
			.sorted(BY_NAME)
			.map(e -> row(e, null, liveByStudent.get(e.attempt().getStudentId())))
			.toList();
	}

	private static Row row(Entry entry, Integer rank, Entry live) {
		LiveExamParticipant p = entry.attempt();
		return new Row(p.getId(), rank, entry.name(), entry.code(), p.getKind(), p.getAttemptNo(), p.getStatus(), entry.tag(),
				entry.score(), entry.maximum(), entry.percent(), p.getSubmittedAt(),
				live == null ? null : live.score(), live == null ? null : live.maximum(), live == null ? null : live.tag());
	}

	private Entry entry(LiveExam exam, LiveExamParticipant p, int liveMaximum, StudentProfile profile) {
		boolean written = LiveExam.WRITTEN.equals(exam.getExamType());
		boolean failedToSubmit = LiveExamParticipant.FAILED_TO_SUBMIT.equals(p.getStatus());
		boolean isFinal = failedToSubmit
				|| (written ? p.getPublishedAt() != null : LiveExamParticipant.SUBMITTED.equals(p.getStatus()));
		int maximum;
		if (written) {
			maximum = p.writtenMaximum(exam);
		}
		else {
			maximum = p.getQuestionSnapshot() != null ? McqScoring.maximum(snapshots.of(p).key()) : liveMaximum;
		}
		String name = profile == null || profile.getFullName() == null ? "" : profile.getFullName();
		String code = profile == null || profile.getStudentCode() == null ? "" : profile.getStudentCode();
		if (!isFinal) {
			String tag = LiveExamParticipant.IN_PROGRESS.equals(p.getStatus()) ? TAG_IN_PROGRESS : TAG_AWAITING;
			return new Entry(p, name, code, maximum, false, tag, null, null);
		}
		// A no-submit is a final zero. A submitted MCQ with no score is also shown as zero rather than left blank.
		BigDecimal score = failedToSubmit || p.getScore() == null ? BigDecimal.ZERO : McqScoring.plain(p.getScore());
		String tag = failedToSubmit || !Boolean.TRUE.equals(p.getPassed()) ? TAG_FAIL : TAG_PASS;
		BigDecimal percent = maximum == 0 ? null
				: score.multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(maximum), 2, RoundingMode.HALF_UP);
		return new Entry(p, name, code, maximum, true, tag, score, percent);
	}

	private static boolean isBoardKind(LiveExamParticipant p) {
		return LiveExamParticipant.LIVE.equals(p.getKind()) || LiveExamParticipant.PRACTICE.equals(p.getKind());
	}

	private Map<UUID, StudentProfile> profiles(List<LiveExamParticipant> all) {
		Map<UUID, StudentProfile> byId = new HashMap<>();
		List<UUID> ids = all.stream().map(LiveExamParticipant::getStudentId).distinct().toList();
		if (!ids.isEmpty()) {
			students.findAllById(ids).forEach(profile -> byId.put(profile.getUserId(), profile));
		}
		return byId;
	}

	private int liveMaximum(LiveExam exam) {
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			return exam.getWrittenMaximum() == null ? 0 : exam.getWrittenMaximum();
		}
		int sum = 0;
		for (LiveExamQuestion question : questions.findByExamIdAndDeletedAtIsNullOrderByPositionAscIdAsc(exam.getId())) {
			sum += question.getMarks();
		}
		return sum;
	}

	private static String fileName(Export export, String extension) {
		String english = export.titleEn() == null ? "" : export.titleEn();
		String slug = english.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
		if (slug.length() > 40) {
			slug = slug.substring(0, 40).replaceAll("-+$", "");
		}
		if (slug.isEmpty()) {
			slug = export.examId().toString();
		}
		return export.view() + "-" + slug + "-" + FILE_DATE.format(export.generatedAt().atZone(DHAKA)) + "." + extension;
	}

	private static String num(BigDecimal value) {
		return value == null ? "" : value.toPlainString();
	}

	private static String submitted(Instant instant) {
		return instant == null ? "" : DOWNLOADED.format(instant.atZone(DHAKA));
	}

	private static void line(StringBuilder csv, String... cells) {
		for (int index = 0; index < cells.length; index++) {
			if (index > 0) {
				csv.append(',');
			}
			csv.append(cell(cells[index]));
		}
		csv.append("\r\n");
	}

	/** Text typed by people (a name, a title): a cell starting with = + - @ gets a leading quote so Excel shows it as text. */
	private static String text(String raw) {
		String value = raw == null ? "" : raw;
		return !value.isEmpty() && "=+-@".indexOf(value.charAt(0)) >= 0 ? "'" + value : value;
	}

	/** Quoted when it holds a comma, quote or line break. */
	private static String cell(String raw) {
		String value = raw == null ? "" : raw;
		if (value.contains(",") || value.contains("\"") || value.contains("\n") || value.contains("\r")) {
			return "\"" + value.replace("\"", "\"\"") + "\"";
		}
		return value;
	}

	private ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/** One result: {@code score} and {@code percent} are null while the row is not final; {@code rank} is set only in the live view. */
	public record Row(UUID participantId, Integer rank, String name, String studentCode, String attemptKind, int attemptNo,
			String status, String tag, BigDecimal score, int maximum, BigDecimal percent, Instant submittedAt, BigDecimal liveScore,
			Integer liveMaximum, String liveTag) {
	}

	/** One view of an exam's results, for the JSON page and both file downloads. */
	public record Export(UUID examId, String titleEn, String titleBn, String examType, String view, Instant generatedAt,
			List<Row> rows) {
	}

	/** A download: the server's file name and its bytes. */
	public record ExportFile(String fileName, byte[] bytes) {
	}

	/** A participant with its name, maximum and result already worked out. */
	private record Entry(LiveExamParticipant attempt, String name, String code, int maximum, boolean isFinal, String tag,
			BigDecimal score, BigDecimal percent) {
	}

}
