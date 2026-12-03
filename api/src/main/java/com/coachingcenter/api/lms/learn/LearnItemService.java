package com.coachingcenter.api.lms.learn;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.common.error.ApiException;
import com.coachingcenter.api.common.error.ErrorCode;
import com.coachingcenter.api.lms.LmsAccess;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsDrafts;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsEnrolmentReader.Enrolment;
import com.coachingcenter.api.lms.LmsExamGrants;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsItemState;
import com.coachingcenter.api.lms.LmsPdfRef;
import com.coachingcenter.api.lms.LmsStanding;

import tools.jackson.databind.ObjectMapper;

/**
 * A student's learn page: the item, its notes and files when open, the play token of a class, and the progress of a class (plan
 * sections 6 and 8). Only an open item gives its content. Every rule is the one in {@link LmsAccess} and the preview store.
 */
@Service
public class LearnItemService {

	/** Done at this share of a class's length, or on a manual mark (plan section 8). */
	private static final double DONE_SHARE = 0.8;

	/** The most ranges one report may carry; the player sends a few per 15 s. */
	private static final int MAX_RANGES = 500;

	private final JdbcTemplate jdbc;

	private final LmsDrafts drafts;

	private final LearnCourseReader reader;

	private final LmsExamGrants examGrants;

	private final ObjectMapper json;

	public LearnItemService(JdbcTemplate jdbc, LmsDrafts drafts, LearnCourseReader reader, LmsExamGrants examGrants,
			ObjectMapper json) {
		this.jdbc = jdbc;
		this.drafts = drafts;
		this.reader = reader;
		this.examGrants = examGrants;
		this.json = json;
	}

	/** An item of the student's course with its place in it. */
	record Located(UUID courseId, LmsCourseDraft draft, LmsItemDraft item, UUID sectionId, LmsStanding.Standing standing,
			LmsItemState state) {

		boolean open() {
			return state == LmsItemState.OPEN;
		}
	}

	/** The item as the student may see it now; 404 for an item that is not in a live course. */
	Located locate(UUID itemId, UUID student) {
		LmsDrafts.LiveItem found = drafts.findLiveItem(itemId).orElseThrow(LearnCourseReader::notFound);
		LmsCourseDraft draft = drafts.liveCourse(found.courseId());
		Optional<Enrolment> enrolment = reader.liveEnrolment(Optional.of(student), found.courseId());
		LmsStanding.Standing standing = enrolment.map(reader::standing).orElse(null);
		LmsItemState state = LmsAccess.itemState(found.item(), standing, true, reader.now());
		return new Located(found.courseId(), draft, found.item(), found.sectionId(), standing, state);
	}

	/** The learn page of an item. Opening an open item records it and gives a free exam its grant. */
	@Transactional
	public LearnViews.ItemDetail detail(UUID itemId) {
		UUID student = LearnViewer.requireStudent();
		Located at = locate(itemId, student);
		LmsItemDraft item = at.item();
		if (at.open()) {
			recordOpened(student, at.courseId(), itemId);
			if (item.free() && item.kind() == LmsItemKind.EXAM) {
				examGrants.ensureFreeGrant(student, itemId);
			}
		}
		Map<UUID, LearnCourseReader.ItemProgress> progress = reader.progressOf(student, at.courseId());
		List<LmsItemDraft> flat = LearnCourseReader.flatItems(at.draft());
		int index = indexOf(flat, itemId);
		UUID previous = index > 0 ? flat.get(index - 1).id() : null;
		UUID next = index >= 0 && index < flat.size() - 1 ? flat.get(index + 1).id() : null;
		boolean open = at.open();
		List<LearnViews.Attachment> attachments = new ArrayList<>();
		if (open) {
			for (int i = 0; i < item.attachments().size(); i++) {
				LmsPdfRef file = item.attachments().get(i);
				attachments.add(new LearnViews.Attachment(i, file.name(), file.byteSize(), file.downloadable()));
			}
		}
		return new LearnViews.ItemDetail(reader.item(item, at.sectionId(), at.standing(), true, progress), at.courseId(),
				at.draft().titleEn(), at.draft().titleBn(), open ? item.notesEn() : "", open ? item.notesBn() : "", attachments,
				reader.sections(at.draft(), at.standing(), true, progress), previous, next,
				open && item.kind() == LmsItemKind.CLASS && !lockedOut(at.standing()));
	}

	/** A locked or ended enrolment reads the questions but cannot post (plan section 10). */
	private static boolean lockedOut(LmsStanding.Standing standing) {
		return standing != null && (standing.status() == LmsEnrolmentStatus.LOCKED || standing.status() == LmsEnrolmentStatus.ENDED);
	}

	/** The play token of an open class, with where the student left off and the watermark (plan section 8). 403 when locked. */
	@Transactional(readOnly = true)
	public LearnViews.Play play(UUID itemId) {
		UUID student = LearnViewer.requireStudent();
		Located at = locate(itemId, student);
		if (!at.open() || at.item().kind() != LmsItemKind.CLASS || at.item().videoId() == null) {
			throw locked();
		}
		LearnCourseReader.ItemProgress mine = reader.progressOf(student, at.courseId()).get(itemId);
		int resumeAt = 0;
		if (mine != null && !mine.done()) {
			for (int[] range : mine.seconds()) {
				resumeAt = Math.max(resumeAt, range[1]);
			}
		}
		Integer minutes = at.item().durationMinutes();
		return new LearnViews.Play("YOUTUBE", LearnPlayToken.encode(at.item().videoId()), resumeAt,
				minutes == null ? null : minutes * 60, watermark(student));
	}

	/**
	 * Records what the player watched: merges the ranges into the stored ones, counts each second once, and marks the class done at 80%
	 * of its length or on a manual mark. A manual {@code done: false} clears the mark.
	 */
	@Transactional
	public LearnViews.ProgressResult report(UUID itemId, LearnProgressReport report) {
		UUID student = LearnViewer.requireStudent();
		Located at = locate(itemId, student);
		if (!at.open()) {
			throw locked();
		}
		LmsItemDraft item = at.item();
		int length = item.durationMinutes() == null ? 0 : item.durationMinutes() * 60;
		LearnCourseReader.ItemProgress existing = reader.progressOf(student, at.courseId()).get(itemId);
		List<int[]> ranges = new ArrayList<>();
		if (existing != null) {
			ranges.addAll(existing.seconds());
		}
		ranges.addAll(clamp(report == null ? null : report.ranges(), length));
		List<int[]> merged = merge(ranges);
		long covered = 0;
		for (int[] range : merged) {
			covered += range[1] - range[0];
		}
		boolean wasDone = existing != null && existing.done();
		Instant doneAt = existing == null ? null : existing.doneAt();
		boolean done = wasDone;
		Boolean manual = report == null ? null : report.done();
		if (manual != null) {
			done = manual;
		}
		else if (length > 0 && covered >= length * DONE_SHARE) {
			done = true;
		}
		if (done && !wasDone) {
			doneAt = reader.now();
		}
		if (!done) {
			doneAt = null;
		}
		Instant opened = existing == null ? null : existing.lastOpenedAt();
		jdbc.update("""
				insert into lms_progress (student_id, item_id, course_id, seconds, done, done_at, last_opened_at)
				values (?, ?, ?, cast(? as jsonb), ?, ?, ?)
				on conflict (student_id, item_id) do update set seconds = excluded.seconds, done = excluded.done,
				  done_at = excluded.done_at
				""", student, itemId, at.courseId(), json.writeValueAsString(merged), done,
				doneAt == null ? null : Timestamp.from(doneAt), opened == null ? null : Timestamp.from(opened));
		LearnCourseReader.ItemProgress now = new LearnCourseReader.ItemProgress(itemId, merged, done, doneAt, opened);
		return new LearnViews.ProgressResult(LearnCourseReader.watchedPercent(item, now), done);
	}

	/** The item's PDF, or one of its attachments, as the file path reads it: only when the item is open (plan section 6, rule 2 and 3). */
	@Transactional(readOnly = true)
	public Optional<LmsPdfRef> file(UUID itemId, Integer attachment) {
		UUID student = LearnViewer.requireStudent();
		Located at = locate(itemId, student);
		if (!at.open()) {
			throw locked();
		}
		LmsPdfRef file;
		if (attachment == null) {
			file = at.item().pdf();
		}
		else if (attachment >= 0 && attachment < at.item().attachments().size()) {
			file = at.item().attachments().get(attachment);
		}
		else {
			file = null;
		}
		return Optional.ofNullable(file).filter(f -> f.storedName() != null);
	}

	/** Records the student's opening of an item: the progress row is made if needed and its last-opened instant is set. */
	private void recordOpened(UUID student, UUID courseId, UUID itemId) {
		jdbc.update("""
				insert into lms_progress (student_id, item_id, course_id, seconds, done, last_opened_at)
				values (?, ?, ?, '[]'::jsonb, false, ?)
				on conflict (student_id, item_id) do update set last_opened_at = excluded.last_opened_at
				""", student, itemId, courseId, Timestamp.from(reader.now()));
	}

	private LearnViews.Watermark watermark(UUID student) {
		List<LearnViews.Watermark> rows = jdbc.query("""
				select coalesce(sp.full_name, '') as name, u.phone, coalesce(sp.student_code, '') as student_code
				from users u left join student_profiles sp on sp.user_id = u.id where u.id = ?
				""", (rs, rowNum) -> new LearnViews.Watermark(rs.getString("name"), watermarkMark(rs)), student);
		return rows.isEmpty() ? new LearnViews.Watermark("", "") : rows.get(0);
	}

	/** The second part of the watermark: the phone, or the student code when the account has no phone (4 Dec: optional). */
	private static String watermarkMark(ResultSet rs) throws SQLException {
		String phone = rs.getString("phone");
		return phone == null || phone.isBlank() ? rs.getString("student_code") : phone;
	}

	/** Ranges inside the class's length, whole seconds, from pairs that are not empty; anything else is dropped. */
	static List<int[]> clamp(List<List<Integer>> ranges, int length) {
		List<int[]> out = new ArrayList<>();
		if (ranges == null) {
			return out;
		}
		for (List<Integer> pair : ranges.subList(0, Math.min(ranges.size(), MAX_RANGES))) {
			if (pair == null || pair.size() != 2 || pair.get(0) == null || pair.get(1) == null) {
				continue;
			}
			long from = Math.max(0, pair.get(0));
			long to = length > 0 ? Math.min(pair.get(1), length) : pair.get(1);
			if (to > from) {
				out.add(new int[] { (int) from, (int) to });
			}
		}
		return out;
	}

	/** Sorted, and overlapping or touching stretches joined (the TS {@code mergeRanges}). */
	static List<int[]> merge(List<int[]> ranges) {
		List<int[]> sorted = new ArrayList<>(ranges);
		sorted.sort(Comparator.comparingInt(range -> range[0]));
		List<int[]> out = new ArrayList<>();
		for (int[] range : sorted) {
			if (range[1] <= range[0]) {
				continue;
			}
			int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
			if (last != null && range[0] <= last[1]) {
				last[1] = Math.max(last[1], range[1]);
			}
			else {
				out.add(new int[] { range[0], range[1] });
			}
		}
		return out;
	}

	private static int indexOf(List<LmsItemDraft> flat, UUID itemId) {
		for (int i = 0; i < flat.size(); i++) {
			if (flat.get(i).id().equals(itemId)) {
				return i;
			}
		}
		return -1;
	}

	/** 403 with the locked message (the web shows it as text). */
	static ApiException locked() {
		return new ApiException(ErrorCode.ACCESS_DENIED, HttpStatus.FORBIDDEN, "courses.errors.locked");
	}

}
