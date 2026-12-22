package com.coachingcenter.api.lms;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

import tools.jackson.databind.ObjectMapper;

/**
 * JDBC helpers for the course tests of every agent: a user, a category, a course with a live draft, its item index, an enrolment with
 * its parts, and a payment. Tests insert rows directly, so one area's test does not need another area's code. Add new helpers at the end.
 */
public final class LmsTestData {

	private static final ObjectMapper JSON = new ObjectMapper();

	private LmsTestData() {
	}

	/** An active user with the given role (STUDENT, MASTER_ADMIN, SYSTEM_ADMIN, INSTRUCTOR), with a fresh phone and email. */
	public static UUID user(JdbcTemplate jdbc, String role) {
		UUID id = UUID.randomUUID();
		String digits = String.valueOf(10000000L + Math.floorMod(id.getMostSignificantBits(), 89999999L));
		jdbc.update("""
				INSERT INTO users (id, phone, email, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, 'x', ?, 'ACTIVE', now(), now())
				""", id, "+88017" + digits, id + "@lms-test.example.com", role);
		return id;
	}

	/** A category with English and Bangla titles. */
	public static UUID category(JdbcTemplate jdbc, String titleEn, String titleBn) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into lms_categories (id, title_en, title_bn, position) values (?, ?, ?, 0)", id, titleEn, titleBn);
		return id;
	}

	/** A category under {@code parent} (V113), at position 0 of its siblings. */
	public static UUID subcategory(JdbcTemplate jdbc, UUID parent, String titleEn, String titleBn) {
		UUID id = UUID.randomUUID();
		jdbc.update("insert into lms_categories (id, title_en, title_bn, position, parent_id) values (?, ?, ?, 0, ?)", id, titleEn, titleBn,
				parent);
		return id;
	}

	/** A minimal live draft: one section with the given items, a price and grace days. */
	public static LmsCourseDraft draft(String titleEn, BigDecimal price, int graceDays, UUID categoryId, List<LmsItemDraft> items) {
		LmsSectionDraft section = new LmsSectionDraft(UUID.randomUUID(), "Section", "সেকশন", items);
		return new LmsCourseDraft(titleEn, "কোর্স", "", "", "", "", categoryId, null, price, null, null, false, graceDays,
				new LmsAccessRule(LmsAccessKind.NONE, null, null), null, List.of(), List.of(), null, List.of(section), null, null, null);
	}

	/** A class item with no video, free or paid. */
	public static LmsItemDraft classItem(boolean free) {
		return new LmsItemDraft(UUID.randomUUID(), LmsItemKind.CLASS, "Class", "ক্লাস", free, null, "YOUTUBE", null, null, 30,
				true, "", "", null, null, List.of());
	}

	/** A course whose live draft is {@code draft} and whose status is DRAFT, PUBLISHED or ARCHIVED. Its items are not indexed. */
	public static UUID course(JdbcTemplate jdbc, UUID createdBy, LmsCourseDraft draft, String status) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO lms_courses (id, status, live_draft, title_en, title_bn, category_id, price, popular, created_by)
				VALUES (?, ?, cast(? as jsonb), ?, ?, ?, ?, ?, ?)
				""", id, status, json(draft), draft.titleEn(), draft.titleBn(), draft.categoryId(), draft.price(),
				draft.popular(), createdBy);
		return id;
	}

	/** Writes the index rows (lms_items) for every item of the draft, as a publish does. */
	public static void indexItems(JdbcTemplate jdbc, UUID courseId, LmsCourseDraft draft) {
		for (LmsSectionDraft section : draft.sections()) {
			for (LmsItemDraft item : section.items()) {
				jdbc.update("""
						INSERT INTO lms_items (id, course_id, section_id, kind, free, available_from, duration_minutes, first_live_at)
						VALUES (?, ?, ?, ?, ?, ?, ?, now())
						""", item.id(), courseId, section.id(), item.kind().name(), item.free(),
						item.availableFrom() == null ? null : Timestamp.from(item.availableFrom()), item.durationMinutes());
			}
		}
	}

	/** An enrolment on the course, with its parts in order (lms_instalments). A manual source and a FULL plan. */
	public static UUID enrolment(JdbcTemplate jdbc, UUID courseId, UUID studentId, UUID createdBy, BigDecimal agreedTotal,
			List<Part> parts) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO lms_enrolments (id, course_id, student_id, source, plan, list_price, agreed_total, started_at, created_by)
				VALUES (?, ?, ?, 'MANUAL', 'FULL', ?, ?, now(), ?)
				""", id, courseId, studentId, agreedTotal, agreedTotal, createdBy);
		int seq = 1;
		for (Part part : parts) {
			jdbc.update("insert into lms_instalments (id, enrolment_id, seq, amount, due_on) values (?, ?, ?, ?, ?)",
					UUID.randomUUID(), id, seq++, part.amount(), part.dueOn());
		}
		return id;
	}

	/** An office payment against an enrolment, or a refund when {@code refund} is set. */
	public static UUID payment(JdbcTemplate jdbc, UUID enrolmentId, BigDecimal amount, LocalDate paidOn, boolean refund,
			UUID recordedBy) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO lms_payments (id, enrolment_id, amount, method, paid_on, receipt_no, refund, recorded_by, recorded_by_role)
				VALUES (?, ?, ?, 'CASH', ?, ?, ?, ?, 'MASTER_ADMIN')
				""", id, enrolmentId, amount, paidOn, "RCP-" + id, refund, recordedBy);
		return id;
	}

	/** One part of an enrolment: its amount and the day it is due. */
	public record Part(BigDecimal amount, LocalDate dueOn) {
	}

	private static String json(Object value) {
		return JSON.writeValueAsString(value);
	}

}
