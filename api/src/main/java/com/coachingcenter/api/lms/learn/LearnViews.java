package com.coachingcenter.api.lms.learn;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsEnrolmentStatus;
import com.coachingcenter.api.lms.LmsItemKind;
import com.coachingcenter.api.lms.LmsItemState;
import com.coachingcenter.api.lms.LmsStanding;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;

/**
 * The JSON shapes of the public and student routes (contracts section 3, types.ts). The field names are the TS names; a record here
 * is one shape of {@code web/src/lib/api/lms/types.ts}.
 */
public final class LearnViews {

	private LearnViews() {
	}

	/** {@code PriceView} of the exam types: the list price, the discount while it is on, and the price a student pays. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Price(BigDecimal price, Integer discountPercent, Instant discountEndsAt, BigDecimal effectivePrice, boolean free,
			boolean moduleOnly) {
	}

	/** An instructor as the course page shows it (the full profile). */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Instructor(UUID id, String nameEn, String nameBn, String bioEn, String bioBn, String photoUrl, UUID userId,
			String userName) {
	}

	/** An instructor as a course card shows it. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record InstructorCard(UUID id, String nameEn, String nameBn, String photoUrl) {
	}

	/** {@code LmsCourseCard}: a course in a list. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Card(UUID id, String titleEn, String titleBn, String summaryEn, String summaryBn, String coverUrl, UUID categoryId,
			Price pricing, boolean instalments, boolean popular, Double ratingAverage, long ratingCount, int classCount, int examCount,
			int materialCount, int totalMinutes, List<InstructorCard> instructors, boolean favourite, boolean enrolled,
			Integer plannedClasses, Integer plannedExams) {
	}

	/** {@code LmsCourseDetail}: the card, its fields, and the enrolled student's own state. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Detail(@JsonUnwrapped Card card, String descriptionEn, String descriptionBn, List<Instructor> instructorsFull,
			List<Section> sections, List<RoutineRow> routine, RoutinePdf routinePdf, List<LmsStanding.ResolvedOption> options,
			LmsAccessRule access, int graceDays, String whatsappUrl, List<Announcement> announcements, EnrolmentView enrolment,
			boolean signedIn, boolean canReview) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record RoutinePdf(String name, long byteSize) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Announcement(UUID id, String titleEn, String titleBn, String bodyEn, String bodyBn, Instant createdAt) {
	}

	/** {@code LmsSectionView}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Section(UUID id, String titleEn, String titleBn, List<Item> items) {
	}

	/** {@code LmsItemView}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Item(UUID id, UUID sectionId, LmsItemKind kind, String titleEn, String titleBn, boolean free, Instant availableFrom,
			Integer durationMinutes, boolean live, String thumbnailUrl, Exam exam, Pdf pdf, LmsItemState state, boolean done,
			int watchedPercent) {
	}

	/** {@code LmsExamRef}: an exam or a package, refreshed from the exam. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Exam(UUID id, String scope, String titleEn, String titleBn, String type, Instant liveAt, Instant endAt,
			Integer examCount) {
	}

	/** A PDF as a student sees it: the file is read through the item's own path. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Pdf(String name, long byteSize, boolean downloadable) {
	}

	/** {@code LmsRoutineRow}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record RoutineRow(UUID itemId, LmsItemKind kind, String titleEn, String titleBn, Instant at, boolean live) {
	}

	/** {@code LmsEnrolmentView}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record EnrolmentView(UUID id, UUID courseId, String source, String plan, LmsEnrolmentStatus status, BigDecimal agreedTotal,
			BigDecimal paid, BigDecimal due, Instant startedAt, Instant accessEndsAt, List<LmsStanding.InstalmentView> instalments,
			LmsStanding.NextDue nextDue, java.time.LocalDate locksOn, Progress progress) {
	}

	/** Done and total of the course's classes and materials (not exams). */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Progress(int done, int total) {
	}

	/** {@code LmsMyCourse}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record MyCourse(Card course, EnrolmentView enrolment, ContinueItem continueItem, NextItem nextItem, PackageRef fromPackage) {
	}

	/** The course package an enrolment came from (V115), or null for a course bought or given on its own. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record PackageRef(UUID id, String titleEn, String titleBn) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record ContinueItem(UUID id, String titleEn, String titleBn, LmsItemKind kind) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record NextItem(UUID id, String titleEn, String titleBn, Instant at, boolean live) {
	}

	/** {@code LmsReview}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Review(UUID id, String authorName, int rating, String comment, Instant createdAt, String status, boolean mine,
			boolean featured) {
	}

	/**
	 * {@code LmsCategory}. {@code courseCount}: published courses in it; {@code branchCourseCount}: in it and every subcategory (V113).
	 */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Category(UUID id, String titleEn, String titleBn, int position, long courseCount, UUID parentId,
			long branchCourseCount) {
	}

	/** {@code LmsItemDetail}: the learn page of one item. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record ItemDetail(Item item, UUID courseId, String courseTitleEn, String courseTitleBn, String notesEn, String notesBn,
			List<Attachment> attachments, List<Section> sections, UUID previousId, UUID nextId, boolean canAsk) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Attachment(int index, String name, long byteSize, boolean downloadable) {
	}

	/** {@code LmsPlay}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Play(String source, String token, int resumeAt, Integer durationSeconds, Watermark watermark) {
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record Watermark(String name, String phone) {
	}

	/** {@code LmsProgressResult}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record ProgressResult(int watchedPercent, boolean done) {
	}

	/** {@code LmsWatchRow}. */
	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record WatchRow(UUID itemId, String titleEn, String titleBn, long opened, long finished) {
	}

}
