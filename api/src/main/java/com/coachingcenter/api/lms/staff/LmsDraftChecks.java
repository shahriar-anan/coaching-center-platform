package com.coachingcenter.api.lms.staff;

import static com.coachingcenter.api.lms.staff.LmsStaffSupport.validation;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.lms.LmsAccessKind;
import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsErrors;
import com.coachingcenter.api.lms.LmsExamRef;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsOptionPart;
import com.coachingcenter.api.lms.LmsPaymentOption;
import com.coachingcenter.api.lms.LmsPdfRef;
import com.coachingcenter.api.lms.LmsSectionDraft;
import com.coachingcenter.api.lms.LmsStanding;

/**
 * The rules a course draft must meet on save and on publish (contracts section 2; plan section 9). The price, option and access rules
 * are the preview store's {@code validateDraft}; the rest are the API's: ids are unique, a class has a YouTube id (once the course is
 * not a draft), an exam item points at a published exam or package, a material and every attachment at a PDF upload, the cover at a
 * picture upload. The checked draft comes back with the server's values in place (the PDF's name and size, the exam's titles and
 * window, the cover's public path, prices to two decimals).
 */
@Component
public class LmsDraftChecks {

	/** A YouTube video id: eleven characters of letters, digits, '-' and '_'. */
	private static final Pattern YOUTUBE_ID = Pattern.compile("[A-Za-z0-9_-]{11}");

	private static final int MAX_COURSE_TITLE = 300;

	/** The largest planned number of classes or exams. */
	private static final int MAX_PLANNED = 999;

	private final JdbcTemplate jdbc;

	private final LmsUploadService uploads;

	private final Clock clock;

	public LmsDraftChecks(JdbcTemplate jdbc, LmsUploadService uploads, Clock clock) {
		this.jdbc = jdbc;
		this.uploads = uploads;
		this.clock = clock;
	}

	/**
	 * Checks a draft and returns it with the server's values. {@code complete} is set for a draft that is or becomes live: then every
	 * class needs its video, every material its PDF, every exam item its exam. A draft being edited may leave them empty.
	 */
	public LmsCourseDraft check(LmsCourseDraft draft, boolean complete) {
		return check(draft, complete, true);
	}

	/**
	 * As {@link #check(LmsCourseDraft, boolean)}; {@code requireCounts} false lets a stored live draft of an older course, which has no
	 * planned counts yet, pass (used only to compare the stored live draft with a new save).
	 */
	public LmsCourseDraft check(LmsCourseDraft draft, boolean complete, boolean requireCounts) {
		if (draft == null) {
			throw validation("body", "Send the course.");
		}
		if (blank(draft.titleEn()) || blank(draft.titleBn())) {
			throw LmsErrors.refuse("titleRequired");
		}
		if (draft.titleEn().trim().length() > MAX_COURSE_TITLE || draft.titleBn().trim().length() > MAX_COURSE_TITLE) {
			throw validation("titleEn", "Use at most " + MAX_COURSE_TITLE + " characters.");
		}
		if (draft.price() == null) {
			throw validation("price", "Enter the price.");
		}
		if (draft.price().signum() < 0) {
			throw LmsErrors.refuse("priceNegative");
		}
		BigDecimal price = draft.price().setScale(2, RoundingMode.HALF_UP);
		LmsAccessRule access = draft.access();
		if (access == null || access.kind() == null) {
			throw validation("access", "Choose how long access lasts.");
		}
		LocalDate today = LmsStanding.dhakaToday(clock);
		List<LmsPaymentOption> options = optionsOf(draft, price, today);
		if (!LmsStanding.optionsPastAccess(options, access, today).isEmpty()) {
			throw LmsErrors.refuse("optionPastAccess");
		}
		if (requireCounts || draft.plannedClasses() != null) {
			requirePlanned(draft.plannedClasses(), "plannedClasses", "Enter the number of classes.");
		}
		if (requireCounts || draft.plannedExams() != null) {
			requirePlanned(draft.plannedExams(), "plannedExams", "Enter the number of exams.");
		}
		Integer discount = draft.discountPercent();
		if (discount != null && (discount < 1 || discount > 99)) {
			throw LmsErrors.refuse("discount");
		}
		BigDecimal discountAmount = discountAmount(draft.discountAmount(), price);
		if (discount != null && discountAmount != null) {
			throw LmsErrors.refuse("discountBoth");
		}
		if (access.kind() == LmsAccessKind.FIXED_DATE && access.endsOn() == null) {
			throw LmsErrors.refuse("accessDate");
		}
		if (access.kind() == LmsAccessKind.DAYS && (access.days() == null || access.days() <= 0)) {
			throw LmsErrors.refuse("accessDays");
		}
		if (draft.graceDays() < 0) {
			throw validation("graceDays", "Grace days cannot be negative.");
		}
		UUID categoryId = draft.categoryId();
		if (categoryId != null) {
			requireCategory(categoryId);
		}
		String cover = uploads.imageStoredName(draft.coverUrl(), "coverUrl");
		List<UUID> instructorIds = list(draft.instructorIds());
		for (UUID instructorId : instructorIds) {
			requireInstructor(instructorId);
		}
		LmsPdfRef routine = pdf(draft.routinePdf(), "routinePdf");

		Set<UUID> ids = new HashSet<>();
		List<LmsSectionDraft> sections = new ArrayList<>();
		for (LmsSectionDraft section : list(draft.sections())) {
			if (section.id() == null || !ids.add(section.id())) {
				throw validation("sections", "Every section and item needs its own id.");
			}
			List<LmsItemDraft> items = new ArrayList<>();
			for (LmsItemDraft item : list(section.items())) {
				if (item.id() == null || !ids.add(item.id())) {
					throw validation("sections", "Every section and item needs its own id.");
				}
				items.add(item(item, complete));
			}
			sections.add(new LmsSectionDraft(section.id(), section.titleEn(), section.titleBn(), items));
		}
		return new LmsCourseDraft(draft.titleEn().trim(), draft.titleBn().trim(), nz(draft.summaryEn()), nz(draft.summaryBn()),
				nz(draft.descriptionEn()), nz(draft.descriptionBn()), categoryId, cover == null ? null : LmsUploadService.publicUrl(cover),
				price, discount, draft.discountEndsAt(), draft.popular(), draft.graceDays(), access, blankToNull(draft.whatsappUrl()),
				instructorIds, options, routine, sections, draft.plannedClasses(), draft.plannedExams(), discountAmount);
	}

	/** A planned count is required and runs 0 to 999 (what the course promises, shown exactly as typed). */
	private static void requirePlanned(Integer value, String field, String message) {
		if (value == null) {
			throw validation(field, message);
		}
		if (value < 0 || value > MAX_PLANNED) {
			throw validation(field, "Use a number from 0 to " + MAX_PLANNED + ".");
		}
	}

	/** A taka discount for the whole course: at least 1, below the price, at most two decimals. Null stays null. */
	private static BigDecimal discountAmount(BigDecimal amount, BigDecimal price) {
		if (amount == null) {
			return null;
		}
		if (amount.compareTo(BigDecimal.ONE) < 0 || amount.compareTo(price) >= 0 || amount.stripTrailingZeros().scale() > 2) {
			throw LmsErrors.refuse("discountAmount");
		}
		return amount.setScale(2, RoundingMode.HALF_UP);
	}

	/** Refuses a category that does not exist or is deleted. */
	public void requireCategory(UUID categoryId) {
		Integer count = jdbc.queryForObject("select count(*) from lms_categories where id = ? and deleted_at is null", Integer.class,
				categoryId);
		if (count == null || count == 0) {
			throw validation("categoryId", "Choose a category.");
		}
	}

	private void requireInstructor(UUID instructorId) {
		Integer count = jdbc.queryForObject("select count(*) from lms_instructors where id = ? and archived_at is null", Integer.class,
				instructorId);
		if (count == null || count == 0) {
			throw validation("instructorIds", "Choose an instructor profile.");
		}
	}

	/** The options with their amounts at two decimals, after the option rules. */
	private static List<LmsPaymentOption> optionsOf(LmsCourseDraft draft, BigDecimal price, LocalDate today) {
		List<LmsPaymentOption> options = list(draft.paymentOptions());
		if (price.signum() == 0 && !options.isEmpty()) {
			throw LmsErrors.refuse("optionsNeedPrice");
		}
		List<LmsPaymentOption> checked = new ArrayList<>();
		Set<UUID> optionIds = new HashSet<>();
		for (LmsPaymentOption option : options) {
			if (option.id() == null || !optionIds.add(option.id())) {
				throw validation("paymentOptions", "Every instalment option needs its own id.");
			}
			List<LmsOptionPart> parts = list(option.parts());
			if (parts.size() < 2) {
				throw LmsErrors.refuse("optionTwoParts");
			}
			for (LmsOptionPart part : parts) {
				if (part.amount() == null || part.amount().signum() <= 0) {
					throw LmsErrors.refuse("partAmount");
				}
			}
			for (LmsOptionPart part : parts.subList(1, parts.size())) {
				if (part.dueDays() == null && part.dueDate() == null) {
					throw LmsErrors.refuse("partDate");
				}
			}
			List<LmsOptionPart> money = new ArrayList<>();
			for (LmsOptionPart part : parts) {
				money.add(new LmsOptionPart(part.seq(), part.amount().setScale(2, RoundingMode.HALF_UP), part.dueDays(), part.dueDate()));
			}
			requireInstalmentOrder(money, today);
			checked.add(new LmsPaymentOption(option.id(), option.labelEn(), option.labelBn(), money));
		}
		return checked;
	}

	/**
	 * From the third part on, each part must fall strictly after the one before it. Days count from today; fixed dates are taken as
	 * written. The second part is not compared with the first (the first is paid today), so a course whose fixed dates have passed
	 * can still be saved.
	 */
	public static void requireInstalmentOrder(List<LmsOptionPart> parts, LocalDate today) {
		List<LmsOptionPart> sorted = parts.stream().sorted(Comparator.comparingInt(LmsOptionPart::seq)).toList();
		LocalDate previous = null;
		for (int index = 1; index < sorted.size(); index++) {
			LmsOptionPart part = sorted.get(index);
			LocalDate due = part.dueDate() != null ? part.dueDate() : today.plusDays(part.dueDays());
			if (index >= 2 && !due.isAfter(previous)) {
				throw LmsErrors.refuse("partOrder");
			}
			previous = due;
		}
	}

	private LmsItemDraft item(LmsItemDraft item, boolean complete) {
		LmsItemKind kind = item.kind();
		if (kind == null) {
			throw validation("kind", "Choose the kind of item.");
		}
		String videoId = blankToNull(item.videoId());
		if (videoId != null && !YOUTUBE_ID.matcher(videoId).matches()) {
			throw validation("videoId", "Use a YouTube link with an 11-character video id.");
		}
		if (kind == LmsItemKind.CLASS && videoId == null && complete) {
			throw validation("videoId", "Add the YouTube link.");
		}
		LmsPdfRef pdf = pdf(item.pdf(), "pdf");
		if (kind == LmsItemKind.MATERIAL && pdf == null && complete) {
			throw validation("pdf", "Upload the PDF.");
		}
		LmsExamRef exam = null;
		if (kind == LmsItemKind.EXAM) {
			if (item.exam() == null && complete) {
				throw validation("exam", "Pick an exam or a package.");
			}
			exam = item.exam() == null ? null : exam(item.exam());
		}
		List<LmsPdfRef> attachments = new ArrayList<>();
		for (LmsPdfRef attachment : list(item.attachments())) {
			attachments.add(pdf(attachment, "attachments"));
		}
		return new LmsItemDraft(item.id(), kind, item.titleEn(), item.titleBn(), item.free(), item.availableFrom(),
				videoId == null ? null : (item.videoSource() == null ? "YOUTUBE" : item.videoSource()), videoId, item.thumbnailUrl(),
				item.durationMinutes(), item.live(), nz(item.notesEn()), nz(item.notesBn()), exam, pdf, attachments);
	}

	/** A PDF reference as stored: the upload's own name and size, and only for a PDF upload. Null stays null. */
	private LmsPdfRef pdf(LmsPdfRef ref, String field) {
		if (ref == null) {
			return null;
		}
		if (blank(ref.storedName())) {
			throw validation(field, "Upload the PDF first.");
		}
		List<LmsPdfRef> rows = jdbc.query("select original_name, byte_size from lms_files where stored_name = ? and kind = ?",
				(rs, rowNum) -> new LmsPdfRef(rs.getString("original_name"), rs.getLong("byte_size"), ref.downloadable(),
						ref.storedName()),
				ref.storedName(), LmsUploadService.KIND_PDF);
		if (rows.isEmpty()) {
			throw validation(field, "Upload the PDF first.");
		}
		return rows.get(0);
	}

	/** An exam or package as it is now: its titles and window, or its exam count. Only a published one may be picked. */
	private LmsExamRef exam(LmsExamRef ref) {
		if (ref.id() == null) {
			throw validation("exam", "Pick an exam or a package.");
		}
		if ("PACKAGE".equals(ref.scope())) {
			List<LmsExamRef> rows = jdbc.query("""
					select m.id, m.title_en, m.title_bn,
					       (select count(*) from live_exam_package_exams pe where pe.module_id = m.id and pe.removed_at is null) as exam_count
					from live_exam_modules m
					where m.id = ? and m.status = 'PUBLISHED' and m.deleted_at is null
					""", (rs, rowNum) -> new LmsExamRef(rs.getObject("id", UUID.class), "PACKAGE", rs.getString("title_en"),
							rs.getString("title_bn"), null, null, null, rs.getInt("exam_count")),
					ref.id());
			return only(rows);
		}
		if (!"EXAM".equals(ref.scope())) {
			throw validation("exam", "Pick an exam or a package.");
		}
		List<LmsExamRef> rows = jdbc.query("""
				select e.id, e.title_en, e.title_bn, e.exam_type, e.live_at, e.ends_at
				from live_exams e
				where e.id = ? and e.status = 'PUBLISHED' and e.deleted_at is null
				""", (rs, rowNum) -> new LmsExamRef(rs.getObject("id", UUID.class), "EXAM", rs.getString("title_en"),
						rs.getString("title_bn"), rs.getString("exam_type"), instant(rs, "live_at"), instant(rs, "ends_at"), null),
				ref.id());
		return only(rows);
	}

	private static LmsExamRef only(List<LmsExamRef> rows) {
		if (rows.isEmpty()) {
			throw validation("exam", "Pick a published exam or package.");
		}
		return rows.get(0);
	}

	private static Instant instant(ResultSet rs, String column) throws SQLException {
		var timestamp = rs.getTimestamp(column);
		return timestamp == null ? null : timestamp.toInstant();
	}

	private static <T> List<T> list(List<T> values) {
		return values == null ? List.of() : values;
	}

	private static boolean blank(String value) {
		return value == null || value.isBlank();
	}

	private static String blankToNull(String value) {
		return blank(value) ? null : value.trim();
	}

	private static String nz(String value) {
		return value == null ? "" : value;
	}

}
