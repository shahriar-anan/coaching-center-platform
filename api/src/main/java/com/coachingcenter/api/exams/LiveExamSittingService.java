package com.coachingcenter.api.exams;

import com.coachingcenter.api.offline.OfflineAdmissionGate;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Path;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.common.web.PageResponse;
import com.coachingcenter.api.files.LocalFileStorage;
import com.coachingcenter.api.files.PdfViewCopies;

import tools.jackson.databind.JsonNode;

@Service
public class LiveExamSittingService {

	static final long MAX_PDF_BYTES = 80L * 1024 * 1024;

	/** Used to lock a sitting row and read it fresh, so a draft upload, a submit and the deadline settle run one after another. */
	@PersistenceContext
	private EntityManager entityManager;

	/** The most exams one page of {@link #myResults} holds, whatever the client asks for. */
	private static final int MAX_RESULT_PAGE = 50;

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private static final DateTimeFormatter DHAKA_TIME = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

	private final LiveExamService exams;

	private final LiveExamRepository examRepository;

	private final LiveExamParticipantRepository participants;

	private final LiveExamAnswerRepository answers;

	private final LiveExamAnswerConfirmationRepository confirmations;

	private final LiveExamQuestionPaperRepository papers;

	private final LiveExamRetakeGrantRepository retakeGrants;

	private final LiveExamAccess access;

	private final LiveExamLeaderboardService leaderboards;

	private final LiveExamStudentStanding standings;

	private final LocalFileStorage files;

	private final PdfCompressor pdfs;

	private final Clock clock;

	private final StudentNoticeWriter notices;

	private final LiveExamMemberships memberships;

	private final LiveExamModuleRepository modules;

	private final McqAttemptSnapshot snapshots;

	private final OfflineAdmissionGate admission;

	private final PdfViewCopies viewCopies;

	public LiveExamSittingService(LiveExamService exams, LiveExamRepository examRepository,
			LiveExamParticipantRepository participants, LiveExamAnswerRepository answers,
			LiveExamAnswerConfirmationRepository confirmations, LiveExamQuestionPaperRepository papers,
			LiveExamRetakeGrantRepository retakeGrants, LiveExamAccess access, LiveExamLeaderboardService leaderboards,
			LiveExamStudentStanding standings, LocalFileStorage files, PdfCompressor pdfs, Clock clock,
			StudentNoticeWriter notices, LiveExamMemberships memberships,
			LiveExamModuleRepository modules, McqAttemptSnapshot snapshots, OfflineAdmissionGate admission,
			PdfViewCopies viewCopies) {
		this.viewCopies = viewCopies;
		this.admission = admission;
		this.exams = exams;
		this.examRepository = examRepository;
		this.participants = participants;
		this.answers = answers;
		this.confirmations = confirmations;
		this.papers = papers;
		this.retakeGrants = retakeGrants;
		this.access = access;
		this.leaderboards = leaderboards;
		this.standings = standings;
		this.files = files;
		this.pdfs = pdfs;
		this.clock = clock;
		this.notices = notices;
		this.memberships = memberships;
		this.modules = modules;
		this.snapshots = snapshots;
	}

	@Transactional
	public StudentExam studentExam(UUID examId, UUID studentId) {
		LiveExamService.ExamView shell = exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		LiveExamParticipant participant = latest(examId, studentId).orElse(null);
		Instant now = clock.instant();
		if (participant != null && !now.isBefore(participant.getDeadlineAt())) {
			postIfDue(participant, exam);
		}
		LiveExamStudentStanding.Standing standing = standings.of(studentId, exam, now);
		boolean posted = participant != null && participant.getSubmittedAt() != null;
		boolean open = participant != null && now.isBefore(participant.getDeadlineAt()) && !posted;
		boolean mcq = LiveExam.MCQ.equals(exam.getExamType());
		List<StudentQuestion> questionViews = null;
		Boolean questionPdf = null;
		// A running MCQ attempt shows its questions without the key. A submitted one shows the key and the explanations at once
		// (ReviewRule); reviewOpensAt is no longer sent.
		if (participant != null && mcq) {
			if (posted) {
				if (ReviewRule.open(exam, participant, now)) {
					questionViews = questionViews(participant, true);
				}
			}
			else if (open) {
				questionViews = questionViews(participant, false);
			}
		}
		// A written sitting offers its paper only until an answer script is stored: the upload is the submission.
		if (open && LiveExam.WRITTEN.equals(exam.getExamType()) && paperFile(exam, participant.getQuestionPaperId()) != null) {
			questionPdf = participant.getAnswerStoredFileName() == null;
		}
		AccessState state = standing.access();
		// The full marks, pass mark and negative mark shown are the attempt's own (D9). Once a retake is on offer they are the
		// current ones instead, because that is what the retake would be sat on.
		boolean ownRules = participant != null && (open || !Boolean.TRUE.equals(standing.status().retakeAvailable()));
		int shownMaximum = ownRules ? maximum(exam, participant) : shell.maximum();
		Integer shownPassPercent = ownRules ? passPercent(exam, participant) : shell.passPercent();
		// The paper header is the one the attempt started with, like its rules. A paper with no header shows its title as before.
		String shownHeader = ownRules && mcq ? snapshots.paperHeader(participant, exam) : exam.getPaperHeader();
		BigDecimal shownNegativeMarks = !mcq ? null
				: ownRules ? snapshots.settings(participant, exam).negativeMarks() : exam.getNegativeMarks();
		return new StudentExam(shell.id(), shell.moduleId(), shell.examType(), shell.paperLanguage(), shell.titleEn(),
				shell.titleBn(), shell.descriptionEn(), shell.descriptionBn(), shell.rulesEn(), shell.rulesBn(),
				shell.liveAt(), shell.endAt(), shell.durationMinutes(), shownPassPercent, shownMaximum,
				shell.status(), shell.finallySaved(), shell.price(), questionPdf, questionViews,
				standing.status().status(), standing.status().retakeAvailable(), sittingView(participant),
				participant != null && participant.getAnswerStoredFileName() != null, standing.status().detail(),
				standing.attempts(),
				new AccessView(state.granted(), state.source(), state.endsAt() == null ? null : state.endsAt().toString(),
						state.expired()), shell.coverUrl(), exam.isAnswersChangeable(), null, shownNegativeMarks, shownHeader,
				draftView(participant));
	}

	/** The first attempt. A student with an open attempt gets it back; one with a finished attempt must use {@link #retake}. */
	@Transactional
	public TakeView take(UUID examId, UUID studentId, JsonNode ignored) {
		admission.requireNotPending(studentId);
		exams.get(examId, false, studentId);
		return firstAttempt(lockedExam(examId), studentId);
	}

	/**
	 * A later attempt. MCQ: any number, once the previous attempt is finished. Written: one, with a retake grant. A student
	 * who never started an MCQ exam whose window has ended gets their first (archived) attempt here, as the current web
	 * sends them (contracts §7.9).
	 */
	@Transactional
	public TakeView retake(UUID examId, UUID studentId) {
		admission.requireNotPending(studentId);
		exams.get(examId, false, studentId);
		LiveExam exam = lockedExam(examId);
		boolean written = LiveExam.WRITTEN.equals(exam.getExamType());
		List<LiveExamParticipant> attempts = participants
			.findByExamIdAndStudentIdAndDeletedAtIsNullOrderByAttemptNoDesc(examId, studentId);
		Instant now = clock.instant();
		if (attempts.isEmpty()) {
			if (written) {
				throw retakeNotAllowed("A written exam has no later attempt until one is granted.");
			}
			String phase = ExamWindow.phase(exam, now);
			if (ExamWindow.ENDED.equals(phase)) {
				return firstAttempt(exam, studentId);
			}
			if (ExamWindow.PRACTICE.equals(phase)) {
				throw retakeNotAllowed("Take the exam first.");
			}
			throw notOpen();
		}
		LiveExamParticipant latest = attempts.get(0);
		LiveExamRetakeGrant grant = null;
		if (written) {
			grant = retakeGrants.findActive(examId, studentId).filter(found -> found.getUsedParticipantId() == null)
				.orElseThrow(() -> retakeNotAllowed("A written exam has one retake, and only when staff grant it."));
		}
		// A sitting past its deadline counts as finished even before the deadline job has posted it.
		postIfDue(latest, exam);
		if (LiveExamParticipant.IN_PROGRESS.equals(latest.getStatus())) {
			throw new ApiException(ErrorCode.ATTEMPT_IN_PROGRESS, HttpStatus.CONFLICT, "An attempt is already in progress.");
		}
		requireSittable(exam, studentId, now);
		if (written && attempts.size() > 1) {
			throw retakeNotAllowed("A written exam has one retake.");
		}
		LiveExamParticipant participant = start(exam, studentId, LiveExamParticipant.RETAKE, latest.getAttemptNo() + 1, now);
		if (grant != null) {
			grant.setUsedParticipantId(participant.getId());
			retakeGrants.save(grant);
		}
		return takeView(participant);
	}

	/** Replaces the whole selection with the payload (the questions it leaves out are cleared). */
	@Transactional
	public void saveAnswers(UUID examId, UUID studentId, JsonNode body) {
		exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		requireMcq(exam);
		LiveExamParticipant participant = answerable(examId, studentId);
		JsonNode selected = body.get("answers");
		if (selected == null || !selected.isArray()) {
			throw validationFailed();
		}
		Map<UUID, Set<UUID>> requested = new LinkedHashMap<>();
		for (JsonNode answer : selected) {
			UUID questionId = readId(answer, "questionId");
			if (requested.put(questionId, optionIds(answer)) != null) {
				throw validationFailed();
			}
		}
		// A question the payload names counts as confirmed (R9); one it leaves out is cleared unless it is final.
		apply(exam, participant, requested, new HashSet<>(requested.keySet()), true);
	}

	/** One question's selection. {@code confirm} makes a multi-answer question final when "answers can be changed" is off. */
	@Transactional
	public SavedAnswer saveAnswer(UUID examId, UUID studentId, UUID questionId, JsonNode body) {
		exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		requireMcq(exam);
		LiveExamParticipant participant = answerable(examId, studentId);
		if (body == null || !body.isObject()) {
			throw validationFailed();
		}
		Set<UUID> chosen = optionIds(body);
		boolean confirm = body.has("confirm") && body.get("confirm").asBoolean();
		if (confirm && chosen.isEmpty()) {
			throw validationFailed();
		}
		Map<UUID, Set<UUID>> requested = new LinkedHashMap<>();
		requested.put(questionId, chosen);
		Set<UUID> confirmed = new HashSet<>();
		if (confirm) {
			confirmed.add(questionId);
		}
		apply(exam, participant, requested, confirmed, false);
		boolean final_ = confirmations.existsById(new LiveExamAnswerConfirmation.Key(participant.getId(), questionId));
		return new SavedAnswer(questionId, List.copyOf(chosen), !exam.isAnswersChangeable() && final_);
	}

	@Transactional
	public PostedResult submit(UUID examId, UUID studentId) {
		exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		LiveExamParticipant participant = latest(examId, studentId)
			.orElseThrow(LiveExamSittingService::notOpen);
		if (clock.instant().isBefore(participant.getStartedAt())) {
			throw notOpen();
		}
		if (clock.instant().isBefore(participant.getDeadlineAt())) {
			if (LiveExam.WRITTEN.equals(exam.getExamType())) {
				locked(participant);
				if (participant.getSubmittedAt() == null) {
					// The uploaded draft becomes the answer script; with nothing uploaded there is nothing to submit.
					if (participant.getDraftStoredFileName() == null && participant.getAnswerStoredFileName() == null) {
						throw new ApiException(ErrorCode.NO_ANSWER_SCRIPT, HttpStatus.CONFLICT, "Upload your answer script before you submit.");
					}
					post(participant, exam);
				}
				return posted(participant, exam);
			}
			if (LiveExam.MCQ.equals(exam.getExamType()) && participant.getSubmittedAt() == null) {
				post(participant, exam);
			}
			return posted(participant, exam);
		}
		postIfDue(participant, exam);
		return posted(participant, exam);
	}

	/** The student's result. {@code attempt} picks one attempt by number; without it, the latest. */
	@Transactional
	public ReviewedResult result(UUID examId, UUID studentId, Integer attempt) {
		LiveExam exam = requireExam(examId);
		LiveExamParticipant participant = participants
			.findByExamIdAndStudentIdAndDeletedAtIsNullOrderByAttemptNoDesc(examId, studentId)
			.stream()
			.filter(found -> attempt == null || found.getAttemptNo() == attempt)
			.findFirst()
			.orElseThrow(this::notFound);
		if (clock.instant().isBefore(participant.getDeadlineAt())) {
			if (participant.getSubmittedAt() == null) {
				throw notOpen();
			}
		}
		else {
			postIfDue(participant, exam);
		}
		// MCQ: the score and the questions with the key and the explanations come at once after submit (ReviewRule).
		Instant now = clock.instant();
		boolean submittedMcq = LiveExam.MCQ.equals(exam.getExamType()) && participant.getSubmittedAt() != null;
		boolean reviewOpen = submittedMcq && ReviewRule.open(exam, participant, now);
		List<StudentQuestion> questionViews = reviewOpen ? questionViews(participant, true) : null;
		BigDecimal score = McqScoring.plain(participant.getScore());
		Boolean passed = participant.getPassed();
		String comment = participant.getComment();
		Boolean evaluatedPdf = participant.getEvaluatedStoredFileName() == null ? null : Boolean.TRUE;
		if (LiveExam.WRITTEN.equals(exam.getExamType())
				&& !LiveExamParticipant.FAILED_TO_SUBMIT.equals(participant.getStatus())
				&& participant.getPublishedAt() == null) {
			score = null;
			passed = null;
			comment = null;
			evaluatedPdf = null;
		}
		LiveExamEvaluationService.RetakeGrantView grant = LiveExam.WRITTEN.equals(exam.getExamType())
				? retakeGrants.findActive(examId, studentId)
					.map(found -> new LiveExamEvaluationService.RetakeGrantView(found.getId(), found.getUsedParticipantId() != null))
					.orElse(null)
				: null;
		boolean answerPdf = LiveExam.WRITTEN.equals(exam.getExamType()) && participant.getAnswerStoredFileName() != null;
		// The question paper tab shows once the paper is open to the student and its file is on disk (see pastQuestionPdf).
		String questionStored = pastPaperOpen(exam, participant, now) ? paperFile(exam, participant.getQuestionPaperId()) : null;
		boolean questionPdf = questionStored != null && java.nio.file.Files.isRegularFile(files.resolve(questionStored));
		return new ReviewedResult(score, maximum(exam, participant), passed, participant.getStatus(), questionViews, comment,
				evaluatedPdf, LiveExamParticipant.legacyKind(participant.getKind()), participant.getKind(),
				participant.getAttemptNo(), leaderboards.positionOf(exam, participant), grant, exam.getTitleEn(),
				exam.getTitleBn(), exam.getExamType(), passPercent(exam, participant), answerPdf, questionPdf, null);
	}

	/** The student's own attempts, oldest first. */
	@Transactional
	public List<AttemptView> attempts(UUID examId, UUID studentId) {
		LiveExam exam = requireExam(examId);
		if (!access.hasEver(studentId, exam)) {
			throw notFound();
		}
		List<AttemptView> views = new ArrayList<>();
		List<LiveExamParticipant> own = participants
			.findByExamIdAndStudentIdAndDeletedAtIsNullOrderByAttemptNoDesc(examId, studentId);
		for (int index = own.size() - 1; index >= 0; index--) {
			LiveExamParticipant participant = own.get(index);
			postIfDue(participant, exam);
			boolean written = LiveExam.WRITTEN.equals(exam.getExamType());
			boolean showScore = written
					? LiveExamParticipant.FAILED_TO_SUBMIT.equals(participant.getStatus()) || participant.getPublishedAt() != null
					: participant.getSubmittedAt() != null;
			views.add(new AttemptView(participant.getId(), participant.getAttemptNo(), participant.getKind(),
					format(participant.getStartedAt()), format(participant.getDeadlineAt()),
					participant.getSubmittedAt() == null ? null : format(participant.getSubmittedAt()), participant.getStatus(),
					showScore ? McqScoring.plain(participant.getScore()) : null, showScore ? participant.getPassed() : null));
		}
		return views;
	}

	/**
	 * The exams the student has sat, one row each from the latest attempt, newest first. Only the caller's own attempts are
	 * read. A deleted exam is left out; an archived or unpublished one stays, so a posted result stays readable. A due MCQ
	 * attempt that is not yet posted is posted first, as {@link #attempts} does; the release rule is {@link #resultVisible}.
	 */
	@Transactional
	public PageResponse<MyExamResult> myResults(UUID studentId, String examType, Pageable pageable) {
		String type = LiveExamTypeFilter.parse(examType);
		Pageable window = PageRequest.of(pageable.getPageNumber(), Math.min(pageable.getPageSize(), MAX_RESULT_PAGE));
		Page<UUID> examIds = participants.findSatExamIds(studentId, type, window);
		Map<UUID, LiveExam> examById = new HashMap<>();
		examRepository.findAllById(examIds.getContent()).forEach(exam -> examById.put(exam.getId(), exam));
		// The attempts are oldest first, so the last one of each exam is its latest.
		Map<UUID, List<LiveExamParticipant>> attemptsByExam = new HashMap<>();
		if (!examIds.isEmpty()) {
			for (LiveExamParticipant own : participants.findByStudentIdAndExamIdInAndDeletedAtIsNull(studentId,
					examIds.getContent())) {
				attemptsByExam.computeIfAbsent(own.getExamId(), ignored -> new ArrayList<>()).add(own);
			}
		}
		Instant now = clock.instant();
		List<MyExamResult> rows = new ArrayList<>();
		for (UUID examId : examIds) {
			LiveExam exam = examById.get(examId);
			List<LiveExamParticipant> own = attemptsByExam.getOrDefault(examId, List.of());
			if (exam == null || own.isEmpty()) {
				continue;
			}
			LiveExamParticipant latest = own.get(own.size() - 1);
			// Only an attempt not yet posted is scored here. A posted one is already scored, and a rescore on every list would cost.
			if (latest.getSubmittedAt() == null) {
				postIfDue(latest, exam);
			}
			LiveExamStudentStatus.Result status = LiveExamStudentStatus.of(exam, latest, now);
			boolean visible = resultVisible(exam, latest);
			LiveExamModule module = memberships.primaryModuleId(exam.getId())
				.flatMap(modules::findByIdAndDeletedAtIsNull)
				.orElse(null);
			rows.add(new MyExamResult(exam.getId(), exam.getTitleEn(), exam.getTitleBn(), exam.getExamType(),
					module == null ? null : module.getId(), module == null ? null : module.getTitleEn(),
					module == null ? null : module.getTitleBn(), exam.getLiveAt() == null ? null : format(exam.getLiveAt()),
					passPercent(exam, latest), status.status(), status.detail(), LiveExamParticipant.legacyKind(latest.getKind()),
					own.size(), latest.getSubmittedAt() == null ? null : format(latest.getSubmittedAt()), visible,
					visible ? McqScoring.plain(latest.getScore()) : null, maximum(exam, latest), visible ? latest.getPassed() : null));
		}
		return PageResponse.from(new PageImpl<>(rows, window, examIds.getTotalElements()));
	}

	/**
	 * Whether the student may see this attempt's score now: an MCQ once submitted, a written script once published or when it
	 * failed to submit. The same rule as {@link #result} and {@link #attempts}.
	 */
	private static boolean resultVisible(LiveExam exam, LiveExamParticipant participant) {
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			return LiveExamParticipant.FAILED_TO_SUBMIT.equals(participant.getStatus()) || participant.getPublishedAt() != null;
		}
		return participant.getSubmittedAt() != null;
	}

	@Transactional
	public void settleParticipant(UUID participantId) {
		LiveExamParticipant participant = participants.findById(participantId).orElseThrow(this::notFound);
		if (participant.getDeletedAt() != null) {
			throw notFound();
		}
		LiveExam exam = requireExam(participant.getExamId());
		if (!clock.instant().isBefore(participant.getDeadlineAt())) {
			locked(participant);
			postIfDue(participant, exam);
		}
	}

	@Transactional
	public void finalizeDue(UUID examId) {
		LiveExam exam = requireExam(examId);
		for (LiveExamParticipant participant : participants.findByExamIdAndDeletedAtIsNull(examId)) {
			if (!clock.instant().isBefore(participant.getDeadlineAt())) {
				locked(participant);
				postIfDue(participant, exam);
			}
		}
	}

	/** The question paper of the student's open sitting: the version they were given, not the exam's current one (E29). */
	@Transactional(readOnly = true)
	public Path questionPdf(UUID examId, UUID studentId) {
		exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		LiveExamParticipant participant = latest(examId, studentId)
			.orElse(null);
		if (participant == null || !clock.instant().isBefore(participant.getDeadlineAt())) {
			throw notFound();
		}
		// The answer script is the submission: once it is stored the paper is no longer offered while the sitting is open.
		if (participant.getAnswerStoredFileName() != null) {
			throw notOpen();
		}
		String stored = paperFile(exam, participant.getQuestionPaperId());
		if (stored == null) {
			throw notFound();
		}
		return storedFile(stored);
	}

	/**
	 * The question paper the student sat, once the exam has ended: at the exam's {@code endsAt}, or at the student's own
	 * deadline when the exam has no {@code endsAt}. The controller serves it view only, with no download. 404 when there is
	 * no sitting or no paper file; before the paper opens, the sitting is not open.
	 */
	@Transactional(readOnly = true)
	public Path pastQuestionPdf(UUID examId, UUID studentId) {
		LiveExam exam = requireExam(examId);
		LiveExamParticipant participant = latest(examId, studentId).orElseThrow(this::notFound);
		if (!pastPaperOpen(exam, participant, clock.instant())) {
			throw notOpen();
		}
		String stored = paperFile(exam, participant.getQuestionPaperId());
		if (stored == null) {
			throw notFound();
		}
		return storedFile(stored);
	}

	/** Whether the student's paper is open to them: the exam's {@code endsAt} has passed, or their own deadline when there is none. */
	private static boolean pastPaperOpen(LiveExam exam, LiveExamParticipant participant, Instant now) {
		Instant opensAt = exam.getEndsAt() != null ? exam.getEndsAt() : participant.getDeadlineAt();
		return !now.isBefore(opensAt);
	}

	/**
	 * The path of a stored file the caller may read, or 404 when it is gone. The controller streams it from disk (no copy
	 * of a 25 MB script on the heap) and may serve its smaller viewing copy instead ({@code PdfViewCopies}).
	 */
	Path storedFile(String storedFileName) {
		Path path = files.resolve(storedFileName);
		if (!java.nio.file.Files.isRegularFile(path)) {
			throw notFound();
		}
		return path;
	}

	/**
	 * The stored file of a paper version. A sitting with no version recorded gets the exam's published paper, and an exam
	 * from before paper versions its own question columns. Null when the exam has no paper.
	 */
	String paperFile(LiveExam exam, UUID paperId) {
		UUID id = paperId != null ? paperId : exam.getQuestionPaperId();
		if (id != null) {
			Optional<LiveExamQuestionPaper> paper = papers.findById(id);
			if (paper.isPresent()) {
				return paper.get().getStoredFileName();
			}
		}
		return exam.getQuestionStoredFileName();
	}

	@Transactional
	public void uploadAnswer(UUID examId, UUID studentId, MultipartFile file) {
		LiveExam exam = requireWrittenExam(examId, studentId);
		LiveExamParticipant participant = openParticipant(examId, studentId);
		storeDraft(participant, file);
		// The one-step upload is the student's submission: the script is posted now, whatever time is left in the sitting.
		post(participant, exam);
	}

	/**
	 * Saves or replaces the draft script of the student's open written sitting (plan: draft on the server). Refused once the sitting is
	 * submitted or its deadline has passed. The deadline is judged when the request arrives, so compressing a large PDF never makes an
	 * in-time upload late. The earlier draft file is removed once the new one is saved.
	 */
	@Transactional
	public DraftView saveDraft(UUID examId, UUID studentId, MultipartFile file) {
		requireWrittenExam(examId, studentId);
		LiveExamParticipant participant = openParticipant(examId, studentId);
		storeDraft(participant, file);
		return draftView(participant);
	}

	/** The bytes of the student's draft script, while the sitting is open. 404 when there is none. */
	@Transactional(readOnly = true)
	public Path draftPdf(UUID examId, UUID studentId) {
		exams.get(examId, false, studentId);
		LiveExamParticipant participant = latest(examId, studentId).orElseThrow(this::notFound);
		if (participant.getDraftStoredFileName() == null || participant.getSubmittedAt() != null) {
			throw notFound();
		}
		return storedFile(participant.getDraftStoredFileName());
	}

	private LiveExam requireWrittenExam(UUID examId, UUID studentId) {
		exams.get(examId, false, studentId);
		LiveExam exam = requireExam(examId);
		if (!LiveExam.WRITTEN.equals(exam.getExamType())) {
			throw new ApiException(ErrorCode.EXAM_TYPE_MISMATCH, HttpStatus.CONFLICT, "Only a written exam accepts a PDF.");
		}
		return exam;
	}

	/** Checks the PDF, compresses it, and stores it as the sitting's draft, replacing the earlier draft file after the commit. */
	private void storeDraft(LiveExamParticipant participant, MultipartFile file) {
		if (file == null || file.getSize() > MAX_PDF_BYTES) {
			throw new ApiException(ErrorCode.FILE_TOO_LARGE, HttpStatus.PAYLOAD_TOO_LARGE, "File is too large.");
		}
		byte[] original;
		try {
			original = file.getBytes();
		}
		catch (IOException exception) {
			throw validationFailed();
		}
		// The header may start a little into the file, as the browser's own check allows (scanner apps add bytes before it).
		if (!PdfCompressor.looksLikePdf(original)) {
			throw validationFailed();
		}
		byte[] compressed = pdfs.compress(original);
		// A submitted script is final: nothing replaces it. (The deadline was checked when the request arrived.)
		if (participant.getAnswerStoredFileName() != null) {
			throw new ApiException(ErrorCode.ANSWER_ALREADY_SUBMITTED, HttpStatus.CONFLICT,
					"The answer script was already submitted.");
		}
		LocalFileStorage.StoredFile stored = files.save(file.getOriginalFilename(), "application/pdf",
				new ByteArrayInputStream(compressed), compressed.length, MAX_PDF_BYTES);
		String previous = participant.getDraftStoredFileName();
		participant.setDraftStoredFileName(stored.storedFileName());
		participant.setDraftOriginalFileName(stored.originalFileName());
		participant.setDraftByteSize(stored.byteSize());
		participant.setDraftUploadedAt(clock.instant());
		participants.saveAndFlush(participant);
		files.commitReplacement(stored.storedFileName(), previous);
		// A large scan gets a smaller copy for viewing, made in the background after the commit. The draft keeps its stored
		// name when it is submitted, so the copy follows it to the answer.
		viewCopies.requestAfterCommit(stored.storedFileName());
	}

	/** The draft of a sitting that is not submitted, or null. */
	private static DraftView draftView(LiveExamParticipant participant) {
		if (participant == null || participant.getSubmittedAt() != null || participant.getDraftStoredFileName() == null) {
			return null;
		}
		return new DraftView(participant.getDraftOriginalFileName(), participant.getDraftByteSize() == null ? 0L : participant.getDraftByteSize(),
				participant.getDraftUploadedAt() == null ? null : participant.getDraftUploadedAt().toString());
	}

	/** Moves a waiting draft to the answer script. A sitting that already has a script keeps it. */
	private static void promoteDraft(LiveExamParticipant participant) {
		if (participant.getDraftStoredFileName() == null || participant.getAnswerStoredFileName() != null) {
			return;
		}
		participant.setAnswerStoredFileName(participant.getDraftStoredFileName());
		participant.setAnswerOriginalFileName(participant.getDraftOriginalFileName());
		participant.setAnswerByteSize(participant.getDraftByteSize());
		participant.setAnswerContentType("application/pdf");
		participant.setDraftStoredFileName(null);
		participant.setDraftOriginalFileName(null);
		participant.setDraftByteSize(null);
		participant.setDraftUploadedAt(null);
	}

	/** Locks the sitting row and reads it fresh, so the caller decides on its current state. */
	private LiveExamParticipant locked(LiveExamParticipant participant) {
		entityManager.flush();
		entityManager.refresh(participant, LockModeType.PESSIMISTIC_WRITE);
		return participant;
	}

	private TakeView firstAttempt(LiveExam exam, UUID studentId) {
		Instant now = clock.instant();
		LiveExamParticipant existing = latest(exam.getId(), studentId).orElse(null);
		if (existing != null) {
			// An open attempt is handed back; a finished one means the student retakes instead.
			if (existing.getSubmittedAt() != null || !now.isBefore(existing.getDeadlineAt())) {
				throw notOpen();
			}
			return takeView(existing);
		}
		requireSittable(exam, studentId, now);
		if (!ExamWindow.canStartFirstAttempt(exam, now)) {
			throw notOpen();
		}
		// Live or archived is decided here and never again (R18): the kind is stored and nothing recomputes it.
		LiveExamParticipant participant = start(exam, studentId, ExamWindow.firstAttemptKind(exam, now), 1, now);
		return takeView(participant);
	}

	/** Holds access that has not ended. A student with no access at all gets a 404, as the exam read does. */
	private void requireSittable(LiveExam exam, UUID studentId, Instant now) {
		AccessState state = access.state(studentId, exam, now);
		if (!state.granted()) {
			throw notFound();
		}
		if (state.expired()) {
			throw new ApiException(ErrorCode.ACCESS_EXPIRED, HttpStatus.CONFLICT, "Your access to this exam has ended.");
		}
	}

	private void postIfDue(LiveExamParticipant participant, LiveExam exam) {
		if (clock.instant().isBefore(participant.getDeadlineAt())) {
			return;
		}
		// A submitted attempt is never scored again (D10): a key edit after submit does not reach its score.
		if (participant.getSubmittedAt() == null) {
			post(participant, exam);
		}
	}

	private void post(LiveExamParticipant participant, LiveExam exam) {
		participant.setSubmittedAt(clock.instant());
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			promoteDraft(participant);
			if (participant.getAnswerStoredFileName() == null) {
				participant.setStatus(LiveExamParticipant.FAILED_TO_SUBMIT);
				participant.setScore(BigDecimal.ZERO);
				participant.setPassed(false);
			}
			else {
				participant.setStatus(LiveExamParticipant.SUBMITTED);
			}
			return;
		}
		scoreMcq(participant, exam, true);
	}

	private void scoreMcq(LiveExamParticipant participant, LiveExam exam, boolean writeNotice) {
		Map<UUID, Set<UUID>> chosen = new HashMap<>();
		for (LiveExamAnswer answer : answers.findByParticipantId(participant.getId())) {
			chosen.computeIfAbsent(answer.getQuestionId(), ignored -> new HashSet<>()).add(answer.getOptionId());
		}
		List<McqScoring.QuestionKey> key = snapshots.of(participant).key();
		// The attempt is marked under the negative marks and pass percent it started with (D9, D10).
		McqAttemptSnapshot.Settings rules = snapshots.settings(participant, exam);
		BigDecimal score = McqScoring.total(key, chosen, rules.negativeMarks()).setScale(2, RoundingMode.HALF_UP);
		participant.setScore(score);
		participant.setPassed(!chosen.isEmpty() && McqScoring.passed(score, McqScoring.maximum(key), rules.passPercent()));
		participant.setStatus(LiveExamParticipant.SUBMITTED);
		if (writeNotice) {
			notices.mcqScore(participant.getStudentId(), exam.getId(), participant.getId());
		}
	}

	private PostedResult posted(LiveExamParticipant participant, LiveExam exam) {
		BigDecimal score = McqScoring.plain(participant.getScore());
		Boolean passed = participant.getPassed();
		if (LiveExam.WRITTEN.equals(exam.getExamType())
				&& !LiveExamParticipant.FAILED_TO_SUBMIT.equals(participant.getStatus())
				&& participant.getPublishedAt() == null) {
			score = null;
			passed = null;
		}
		return new PostedResult(participant.getId(), score, maximum(exam, participant), passed, participant.getStatus(),
				participant.getAttemptNo(), leaderboards.positionOf(exam, participant));
	}

	/** The student's latest attempt on the exam, or empty. */
	private Optional<LiveExamParticipant> latest(UUID examId, UUID studentId) {
		return participants.findByExamIdAndStudentIdAndDeletedAtIsNullOrderByAttemptNoDesc(examId, studentId).stream()
			.findFirst();
	}

	/** The pass percent an attempt is judged on: the one it started with, for either exam type. */
	private Integer passPercent(LiveExam exam, LiveExamParticipant attempt) {
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			return attempt.writtenPassPercent(exam);
		}
		return snapshots.settings(attempt, exam).passPercent();
	}

	/** The highest mark an attempt can give: a written exam's maximum, or the sum of the marks of the attempt's own questions. */
	private int maximum(LiveExam exam, LiveExamParticipant attempt) {
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			return attempt.writtenMaximum(exam);
		}
		return McqScoring.maximum(snapshots.of(attempt).key());
	}

	/**
	 * {@code reveal} adds the correct options and explanations. Callers pass true only when the review is open ({@link ReviewRule}),
	 * never for a running attempt. The questions are the attempt's own copy (D9, D13), so a reload shows the wording it started with.
	 */
	private List<StudentQuestion> questionViews(LiveExamParticipant participant, boolean reveal) {
		Map<UUID, Set<UUID>> selected = new HashMap<>();
		for (LiveExamAnswer answer : answers.findByParticipantId(participant.getId())) {
			selected.computeIfAbsent(answer.getQuestionId(), ignored -> new HashSet<>()).add(answer.getOptionId());
		}
		List<StudentQuestion> views = new ArrayList<>();
		for (McqAttemptSnapshot.SnapshotQuestion question : snapshots.of(participant).questions) {
			Set<UUID> chosen = selected.getOrDefault(question.id, Set.of());
			List<StudentOption> optionViews = new ArrayList<>();
			for (McqAttemptSnapshot.SnapshotOption option : question.options) {
				optionViews.add(new StudentOption(option.id, option.text, reveal ? option.correct : null,
						chosen.contains(option.id)));
			}
			views.add(new StudentQuestion(question.id, question.stem, question.marks,
					reveal ? question.explanation : null, optionViews, question.multipleAnswer));
		}
		return views;
	}

	/**
	 * Validates the payload against the paper and the "answers can be changed" rule (R9), then stores it. {@code
	 * replaceMissing} clears the questions the payload leaves out, except the ones that are final.
	 */
	private void apply(LiveExam exam, LiveExamParticipant participant, Map<UUID, Set<UUID>> requested, Set<UUID> confirm,
			boolean replaceMissing) {
		// The answer is checked against the question set the attempt started with, so a row added or removed since is not a choice.
		Map<UUID, McqAttemptSnapshot.SnapshotQuestion> byId = new HashMap<>();
		Map<UUID, Set<UUID>> optionIdsByQuestion = new HashMap<>();
		for (McqAttemptSnapshot.SnapshotQuestion question : snapshots.of(participant).questions) {
			byId.put(question.id, question);
			Set<UUID> optionIds = new HashSet<>();
			for (McqAttemptSnapshot.SnapshotOption option : question.options) {
				optionIds.add(option.id);
			}
			optionIdsByQuestion.put(question.id, optionIds);
		}
		for (Map.Entry<UUID, Set<UUID>> entry : requested.entrySet()) {
			McqAttemptSnapshot.SnapshotQuestion question = byId.get(entry.getKey());
			if (question == null || !optionIdsByQuestion.getOrDefault(entry.getKey(), Set.of()).containsAll(entry.getValue())
					|| (!question.multipleAnswer && entry.getValue().size() > 1)) {
				throw validationFailed();
			}
		}
		Map<UUID, Set<UUID>> current = new HashMap<>();
		for (LiveExamAnswer answer : answers.findByParticipantId(participant.getId())) {
			current.computeIfAbsent(answer.getQuestionId(), ignored -> new HashSet<>()).add(answer.getOptionId());
		}
		Set<UUID> confirmed = new HashSet<>();
		confirmations.findByParticipantId(participant.getId()).forEach(row -> confirmed.add(row.getQuestionId()));
		boolean changeable = exam.isAnswersChangeable();
		Set<UUID> locked = new HashSet<>();
		if (!changeable) {
			for (McqAttemptSnapshot.SnapshotQuestion question : byId.values()) {
				boolean answered = !current.getOrDefault(question.id, Set.of()).isEmpty();
				// A single-answer question is final at its first choice; a multi-answer one when the student confirms it.
				if (confirmed.contains(question.id) || (!question.multipleAnswer && answered)) {
					locked.add(question.id);
				}
			}
			for (Map.Entry<UUID, Set<UUID>> entry : requested.entrySet()) {
				if (locked.contains(entry.getKey()) && !entry.getValue().equals(current.getOrDefault(entry.getKey(), Set.of()))) {
					throw new ApiException(ErrorCode.ANSWER_LOCKED, HttpStatus.CONFLICT, "This answer is final.");
				}
			}
		}
		Map<UUID, Set<UUID>> next = new LinkedHashMap<>();
		if (!replaceMissing) {
			current.forEach((questionId, chosen) -> next.put(questionId, chosen));
		}
		else {
			for (UUID questionId : locked) {
				if (current.containsKey(questionId)) {
					next.put(questionId, current.get(questionId));
				}
			}
		}
		requested.forEach((questionId, chosen) -> {
			if (chosen.isEmpty()) {
				next.remove(questionId);
			}
			else {
				next.put(questionId, chosen);
			}
		});
		answers.deleteByParticipantId(participant.getId());
		answers.flush();
		List<LiveExamAnswer> rows = new ArrayList<>();
		next.forEach((questionId, chosen) -> chosen.forEach(optionId -> {
			LiveExamAnswer row = new LiveExamAnswer();
			row.setParticipantId(participant.getId());
			row.setQuestionId(questionId);
			row.setOptionId(optionId);
			rows.add(row);
		}));
		answers.saveAll(rows);
		if (!changeable) {
			for (Map.Entry<UUID, Set<UUID>> entry : requested.entrySet()) {
				McqAttemptSnapshot.SnapshotQuestion question = byId.get(entry.getKey());
				boolean final_ = !entry.getValue().isEmpty() && (!question.multipleAnswer || confirm.contains(entry.getKey()));
				if (final_ && !confirmed.contains(entry.getKey())) {
					LiveExamAnswerConfirmation row = new LiveExamAnswerConfirmation();
					row.setParticipantId(participant.getId());
					row.setQuestionId(entry.getKey());
					row.setConfirmedAt(clock.instant());
					confirmations.save(row);
				}
			}
		}
	}

	/** The options a payload item selects: {@code optionIds}, or the older single {@code optionId}. */
	private static Set<UUID> optionIds(JsonNode item) {
		Set<UUID> chosen = new LinkedHashSet<>();
		JsonNode many = item.get("optionIds");
		if (many != null && !many.isNull()) {
			if (!many.isArray()) {
				throw validationFailed();
			}
			for (JsonNode id : many) {
				chosen.add(parseId(id));
			}
			return chosen;
		}
		chosen.add(readId(item, "optionId"));
		return chosen;
	}

	private static void requireMcq(LiveExam exam) {
		if (!LiveExam.MCQ.equals(exam.getExamType())) {
			throw new ApiException(ErrorCode.EXAM_TYPE_MISMATCH, HttpStatus.CONFLICT, "Only an MCQ exam saves options.");
		}
	}

	private LiveExamParticipant openParticipant(UUID examId, UUID studentId) {
		LiveExamParticipant participant = locked(latest(examId, studentId)
			.orElseThrow(LiveExamSittingService::notOpen));
		// Past the deadline a late upload is a deadline refusal, whatever was already posted.
		if (!clock.instant().isBefore(participant.getDeadlineAt())) {
			throw new ApiException(ErrorCode.DEADLINE_PASSED, HttpStatus.CONFLICT, "The sitting deadline has passed.");
		}
		// A script already posted (a submitted written sitting) is refused as submitted, not as a late upload.
		if (LiveExamParticipant.SUBMITTED.equals(participant.getStatus()) || participant.getSubmittedAt() != null) {
			throw new ApiException(ErrorCode.ANSWER_ALREADY_SUBMITTED, HttpStatus.CONFLICT, "The answer script was already submitted.");
		}
		if (!LiveExamParticipant.IN_PROGRESS.equals(participant.getStatus())) {
			throw new ApiException(ErrorCode.DEADLINE_PASSED, HttpStatus.CONFLICT, "The sitting deadline has passed.");
		}
		return participant;
	}

	/** The attempt that takes answers: the latest, before its deadline and before it is submitted. */
	private LiveExamParticipant answerable(UUID examId, UUID studentId) {
		LiveExamParticipant participant = latest(examId, studentId)
			.orElseThrow(LiveExamSittingService::notOpen);
		if (!clock.instant().isBefore(participant.getDeadlineAt())
				|| LiveExamParticipant.FAILED_TO_SUBMIT.equals(participant.getStatus())) {
			throw new ApiException(ErrorCode.DEADLINE_PASSED, HttpStatus.CONFLICT, "The sitting deadline has passed.");
		}
		// A submitted MCQ is final (its key is already shown after submit), so it can no longer change.
		if (participant.getSubmittedAt() != null) {
			throw new ApiException(ErrorCode.ANSWER_ALREADY_SUBMITTED, HttpStatus.CONFLICT, "The attempt was already submitted.");
		}
		return participant;
	}

	private LiveExamParticipant start(LiveExam exam, UUID studentId, String kind, int attemptNo, Instant started) {
		LiveExamParticipant participant = new LiveExamParticipant();
		participant.setExamId(exam.getId());
		participant.setStudentId(studentId);
		participant.setKind(kind);
		participant.setAttemptNo(attemptNo);
		participant.setStartedAt(started);
		participant.setDeadlineAt(ExamWindow.deadline(exam, started));
		participant.setStatus(LiveExamParticipant.IN_PROGRESS);
		// A written sitting keeps the paper version it was given, so a later PDF change does not reach it (E29).
		participant.setQuestionPaperId(exam.getQuestionPaperId());
		// An MCQ attempt keeps the questions it starts with, so a later edit does not change its paper or its score (D9).
		if (LiveExam.MCQ.equals(exam.getExamType())) {
			participant.setQuestionSnapshot(snapshots.capture(exam));
		}
		// A written attempt keeps the maximum it is sat on, so a later change to the exam's maximum does not re-percent it.
		if (LiveExam.WRITTEN.equals(exam.getExamType())) {
			participant.setWrittenMaximum(exam.getWrittenMaximum());
			participant.setWrittenPassPercent(exam.getPassPercent());
		}
		return participants.save(participant);
	}

	/** The student's own sitting, or null when there is none. Only ever the requesting student's row. */
	private SittingView sittingView(LiveExamParticipant participant) {
		if (participant == null) {
			return null;
		}
		return new SittingView(LiveExamParticipant.legacyKind(participant.getKind()), participant.getKind(),
				participant.getAttemptNo(), format(participant.getStartedAt()), format(participant.getDeadlineAt()),
				participant.getSubmittedAt() == null ? null : format(participant.getSubmittedAt()));
	}

	private TakeView takeView(LiveExamParticipant participant) {
		return new TakeView(participant.getId(), participant.getExamId(),
				LiveExamParticipant.legacyKind(participant.getKind()), participant.getKind(), format(clock.instant()),
				format(participant.getDeadlineAt()), format(participant.getStartedAt()), participant.getAttemptNo());
	}

	private LiveExam requireExam(UUID id) {
		return examRepository.findByIdAndDeletedAtIsNull(id).orElseThrow(this::notFound);
	}

	private void lockExam(UUID examId) {
		examRepository.lockById(examId).orElseThrow(this::notFound);
	}

	/**
	 * The exam, locked, for a student's new attempt. The status is read again under the lock: a withdraw that committed after the
	 * student's first read must not start a sitting on a withdrawn exam.
	 */
	private LiveExam lockedExam(UUID examId) {
		lockExam(examId);
		LiveExam exam = requireExam(examId);
		if (!LiveExam.PUBLISHED.equals(exam.getStatus())) {
			throw notFound();
		}
		return exam;
	}

	private static UUID readId(JsonNode answer, String field) {
		if (answer == null || !answer.has(field) || answer.get(field).isNull()) {
			throw validationFailed();
		}
		return parseId(answer.get(field));
	}

	private static UUID parseId(JsonNode node) {
		try {
			return UUID.fromString(node.asText());
		}
		catch (IllegalArgumentException exception) {
			throw validationFailed();
		}
	}

	private static String format(Instant instant) {
		return DHAKA_TIME.format(instant.atZone(DHAKA));
	}

	private static ApiException notOpen() {
		return new ApiException(ErrorCode.SITTING_NOT_OPEN, HttpStatus.CONFLICT, "The sitting is not open.");
	}

	private static ApiException retakeNotAllowed(String message) {
		return new ApiException(ErrorCode.RETAKE_NOT_ALLOWED, HttpStatus.CONFLICT, message);
	}

	private static ApiException validationFailed() {
		return new ApiException(ErrorCode.VALIDATION_FAILED, HttpStatus.BAD_REQUEST, "Request validation failed.");
	}

	private ApiException notFound() {
		return new ApiException(ErrorCode.RESOURCE_NOT_FOUND, HttpStatus.NOT_FOUND, "Resource not found.");
	}

	/**
	 * {@code myStatus} is the legacy status the current web knows; {@code myStatusDetail} also carries ARCHIVED_OPEN,
	 * PRACTICE_OPEN and EXPIRED. {@code sitting} is the latest attempt; {@code attempts} counts them. {@code questions} carries
	 * the key for a submitted MCQ. {@code reviewOpensAt} is always null now (the review opens at submit); the field stays in the
	 * contract and is left out of the JSON.
	 */
	public record StudentExam(UUID id, UUID moduleId, String examType, String paperLanguage, String titleEn,
			String titleBn, String descriptionEn, String descriptionBn, String rulesEn, String rulesBn, String liveAt,
			String endAt, int durationMinutes, Integer passPercent, int maximum, String status, boolean finallySaved,
			java.math.BigDecimal price, Boolean questionPdf, List<StudentQuestion> questions, String myStatus,
			Boolean retakeAvailable, SittingView sitting, Boolean answerStored, String myStatusDetail, int attempts,
			AccessView access, String coverUrl, boolean answersChangeable, String reviewOpensAt, BigDecimal negativeMarks,
			String paperHeader, DraftView answerDraft) {
	}

	/** The written script uploaded but not submitted yet: its name, size and when it was uploaded. */
	public record DraftView(String fileName, long byteSize, String uploadedAt) {
	}

	public record AccessView(boolean granted, String source, String endsAt, boolean expired) {
	}

	public record StudentQuestion(UUID id, String stem, int marks, String explanation, List<StudentOption> options,
			boolean multipleAnswer) {
	}

	public record StudentOption(UUID id, String text, Boolean correct, Boolean selected) {
	}

	/**
	 * The student's own open or past sitting: kind, start, deadline, and when they submitted early (or null). {@code kind}
	 * is the legacy LIVE or RETAKE; {@code attemptKind} is the full value (NR-01, contracts §7.7).
	 */
	public record SittingView(String kind, String attemptKind, int attemptNo, String startedAt, String deadlineAt,
			String submittedAt) {
	}

	public record TakeView(UUID id, UUID examId, String kind, String attemptKind, String serverTime, String deadlineAt,
			String startedAt, int attemptNo) {
	}

	public record PostedResult(UUID participantId, BigDecimal score, int maximum, Boolean passed, String status,
			int attemptNo, LiveExamLeaderboardService.Position position) {
	}

	/**
	 * The attempt's result. The exam's own titles, type and pass percent come with it, so the result page can still show the
	 * result when the exam read refuses an archived or unpublished exam (the posted result stays readable). {@code answerPdf}
	 * says the attempt has a submitted answer script (never for MCQ). {@code questions} (the key and the explanations) is left
	 * out only for an MCQ that is not submitted. {@code reviewOpensAt} is always null now (the review opens at submit).
	 */
	public record ReviewedResult(BigDecimal score, int maximum, Boolean passed, String status, List<StudentQuestion> questions,
			String comment, Boolean evaluatedPdf, String kind, String attemptKind, int attemptNo,
			LiveExamLeaderboardService.Position position, LiveExamEvaluationService.RetakeGrantView retakeGrant,
			String examTitleEn, String examTitleBn, String examType, Integer passPercent, boolean answerPdf,
			boolean questionPdf, String reviewOpensAt) {
	}

	/** One of the student's attempts. New route, so it carries {@code attemptKind} alone. */
	public record AttemptView(UUID id, int attemptNo, String attemptKind, String startedAt, String deadlineAt,
			String submittedAt, String status, BigDecimal score, Boolean passed) {
	}

	public record SavedAnswer(UUID questionId, List<UUID> optionIds, boolean confirmed) {
	}

	/**
	 * One exam the student has sat, from its latest attempt. {@code status} and {@code detail} are the same values the exam
	 * read gives ({@link LiveExamStudentStatus}). {@code score} and {@code passed} are set only when {@code resultVisible}; the
	 * maximum is always there. {@code kind} is the legacy LIVE or RETAKE.
	 */
	public record MyExamResult(UUID examId, String titleEn, String titleBn, String examType, UUID moduleId,
			String moduleTitleEn, String moduleTitleBn, String liveAt, Integer passPercent, String status, String detail,
			String kind, int attempts, String submittedAt, boolean resultVisible, BigDecimal score, int maximum,
			Boolean passed) {
	}

}
