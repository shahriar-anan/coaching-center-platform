package com.coachingcenter.api.lms.staff;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import com.coachingcenter.api.lms.LmsAccessRule;
import com.coachingcenter.api.lms.LmsCourseDraft;
import com.coachingcenter.api.lms.LmsItemDraft;
import com.coachingcenter.api.lms.LmsPaymentOption;
import com.coachingcenter.api.lms.LmsSectionDraft;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The change list the Master Admin reads before publishing (plan section 9; the port of the preview's {@code changeList}). The keys are
 * the i18n keys under {@code courses.changes}, exactly as the preview writes them.
 */
@Component
public class LmsChangeList {

	private static final List<String> FIELDS = List.of("titleEn", "titleBn", "summaryEn", "summaryBn", "descriptionEn",
			"descriptionBn", "categoryId", "coverUrl", "price", "discountPercent", "discountAmount", "discountEndsAt", "plannedClasses",
			"plannedExams", "popular", "graceDays", "whatsappUrl");

	private final JdbcTemplate jdbc;

	private final ObjectMapper json;

	public LmsChangeList(JdbcTemplate jdbc, ObjectMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	/** What the staged revision changes from the live version. */
	public List<Change> between(LmsCourseDraft live, LmsCourseDraft staged) {
		List<Change> out = new ArrayList<>();
		for (String field : FIELDS) {
			Object before = value(live, field);
			Object after = value(staged, field);
			if (!Objects.equals(before, after)) {
				String beforeText = shown(before);
				String afterText = shown(after);
				if ("categoryId".equals(field)) {
					beforeText = categoryName(live.categoryId());
					afterText = categoryName(staged.categoryId());
				}
				out.add(new Change("fields." + field, null, beforeText, afterText));
			}
		}
		if (!Objects.equals(live.access(), staged.access())) {
			out.add(new Change("fields.access", null, accessText(live.access()), accessText(staged.access())));
		}
		if (!Objects.equals(live.instructorIds(), staged.instructorIds())) {
			out.add(new Change("fields.instructors", null, instructorNames(live.instructorIds()), instructorNames(staged.instructorIds())));
		}
		if (!Objects.equals(live.paymentOptions(), staged.paymentOptions())) {
			out.add(new Change("fields.paymentOptions", null, optionsText(live.paymentOptions()), optionsText(staged.paymentOptions())));
		}
		if (!Objects.equals(live.routinePdf(), staged.routinePdf())) {
			out.add(new Change("fields.routinePdf", null, live.routinePdf() == null ? null : live.routinePdf().name(),
					staged.routinePdf() == null ? null : staged.routinePdf().name()));
		}
		sections(live, staged, out);
		items(live, staged, out);
		return out;
	}

	private static void sections(LmsCourseDraft live, LmsCourseDraft staged, List<Change> out) {
		Map<UUID, LmsSectionDraft> liveSections = new HashMap<>();
		for (LmsSectionDraft section : live.sections()) {
			liveSections.put(section.id(), section);
		}
		Map<UUID, LmsSectionDraft> stagedSections = new HashMap<>();
		for (LmsSectionDraft section : staged.sections()) {
			stagedSections.put(section.id(), section);
		}
		for (LmsSectionDraft section : staged.sections()) {
			LmsSectionDraft before = liveSections.get(section.id());
			if (before == null) {
				out.add(new Change("sectionAdded", params("title", section.titleEn()), null, null));
			}
			else if (!before.titleEn().equals(section.titleEn()) || !before.titleBn().equals(section.titleBn())) {
				out.add(new Change("sectionRenamed", null, before.titleEn(), section.titleEn()));
			}
		}
		for (LmsSectionDraft section : live.sections()) {
			if (!stagedSections.containsKey(section.id())) {
				out.add(new Change("sectionRemoved", params("title", section.titleEn()), null, null));
			}
		}
		String liveOrder = joinSectionIds(live.sections(), stagedSections.keySet());
		String stagedOrder = joinSectionIds(staged.sections(), liveSections.keySet());
		if (!liveOrder.equals(stagedOrder)) {
			out.add(new Change("sectionsReordered", null, null, null));
		}
	}

	private static String joinSectionIds(List<LmsSectionDraft> sections, java.util.Set<UUID> keep) {
		StringBuilder text = new StringBuilder();
		for (LmsSectionDraft section : sections) {
			if (keep.contains(section.id())) {
				text.append(section.id()).append(',');
			}
		}
		return text.toString();
	}

	private void items(LmsCourseDraft live, LmsCourseDraft staged, List<Change> out) {
		Map<UUID, LmsItemDraft> liveItems = new HashMap<>();
		for (LmsSectionDraft section : live.sections()) {
			for (LmsItemDraft item : section.items()) {
				liveItems.put(item.id(), item);
			}
		}
		Map<UUID, LmsItemDraft> stagedItems = new HashMap<>();
		for (LmsSectionDraft section : staged.sections()) {
			for (LmsItemDraft item : section.items()) {
				stagedItems.put(item.id(), item);
			}
		}
		for (LmsSectionDraft section : staged.sections()) {
			for (LmsItemDraft item : section.items()) {
				LmsItemDraft before = liveItems.get(item.id());
				if (before == null) {
					out.add(new Change("itemAdded", params("title", item.titleEn(), "section", section.titleEn()), null, null));
					continue;
				}
				List<String> changed = changedFields(before, item);
				if (!changed.isEmpty()) {
					out.add(new Change("itemChanged", params("title", item.titleEn(), "fields", String.join(", ", changed)), null, null));
				}
			}
		}
		for (LmsSectionDraft section : live.sections()) {
			for (LmsItemDraft item : section.items()) {
				if (!stagedItems.containsKey(item.id())) {
					out.add(new Change("itemRemoved", params("title", item.titleEn()), null, null));
				}
			}
		}
		moves(live, staged, out);
	}

	/** Items that went to another section, and sections whose kept items stand in another order. */
	private static void moves(LmsCourseDraft live, LmsCourseDraft staged, List<Change> out) {
		Map<UUID, LmsSectionDraft> from = new HashMap<>();
		Map<UUID, LmsSectionDraft> liveSections = new HashMap<>();
		for (LmsSectionDraft section : live.sections()) {
			liveSections.put(section.id(), section);
			section.items().forEach(item -> from.put(item.id(), section));
		}
		for (LmsSectionDraft section : staged.sections()) {
			for (LmsItemDraft item : section.items()) {
				LmsSectionDraft before = from.get(item.id());
				if (before != null && !before.id().equals(section.id())) {
					out.add(new Change("itemMoved", params("title", item.titleEn()), before.titleEn(), section.titleEn()));
				}
			}
			LmsSectionDraft old = liveSections.get(section.id());
			if (old == null) {
				continue;
			}
			List<UUID> kept = section.items().stream().map(LmsItemDraft::id).toList();
			List<UUID> had = old.items().stream().map(LmsItemDraft::id).toList();
			List<LmsItemDraft> was = old.items().stream().filter(item -> kept.contains(item.id())).toList();
			List<LmsItemDraft> now = section.items().stream().filter(item -> had.contains(item.id())).toList();
			if (!was.stream().map(LmsItemDraft::id).toList().equals(now.stream().map(LmsItemDraft::id).toList())) {
				out.add(new Change("itemsReordered", params("section", section.titleEn()), titles(was), titles(now)));
			}
		}
	}

	private static String titles(List<LmsItemDraft> items) {
		return String.join(", ", items.stream().map(LmsItemDraft::titleEn).toList());
	}

	private List<String> changedFields(LmsItemDraft before, LmsItemDraft after) {
		JsonNode a = json.valueToTree(before);
		JsonNode b = json.valueToTree(after);
		List<String> changed = new ArrayList<>();
		for (Map.Entry<String, JsonNode> entry : b.properties()) {
			if (!Objects.equals(a.get(entry.getKey()), entry.getValue())) {
				changed.add(entry.getKey());
			}
		}
		return changed;
	}

	private String categoryName(UUID categoryId) {
		if (categoryId == null) {
			return null;
		}
		// The path from the top root down, as "Law › Bar exam" (V113 nests categories).
		List<String> titles = new ArrayList<>();
		java.util.Set<UUID> seen = new java.util.HashSet<>();
		UUID current = categoryId;
		while (current != null && seen.add(current)) {
			List<Map<String, Object>> rows = jdbc.queryForList("select title_en, parent_id from lms_categories where id = ?", current);
			if (rows.isEmpty()) {
				break;
			}
			titles.add(0, (String) rows.get(0).get("title_en"));
			current = (UUID) rows.get(0).get("parent_id");
		}
		return titles.isEmpty() ? null : String.join(" › ", titles);
	}

	private String instructorNames(List<UUID> ids) {
		if (ids == null || ids.isEmpty()) {
			return null;
		}
		List<String> names = new ArrayList<>();
		for (UUID id : ids) {
			List<String> found = jdbc.queryForList("select name_en from lms_instructors where id = ?", String.class, id);
			names.add(found.isEmpty() ? id.toString() : found.get(0));
		}
		return String.join(", ", names);
	}

	private static String optionsText(List<LmsPaymentOption> options) {
		if (options == null || options.isEmpty()) {
			return null;
		}
		List<String> parts = new ArrayList<>();
		for (LmsPaymentOption option : options) {
			List<String> amounts = new ArrayList<>();
			option.parts().forEach(part -> amounts.add(part.amount().stripTrailingZeros().toPlainString()));
			parts.add(option.labelEn() + ": " + String.join(" + ", amounts));
		}
		return String.join("; ", parts);
	}

	private static String accessText(LmsAccessRule access) {
		if (access == null) {
			return "no end";
		}
		return switch (access.kind()) {
			case FIXED_DATE -> "until " + access.endsOn();
			case DAYS -> access.days() + " days";
			default -> "no end";
		};
	}

	/** A field's value for comparison and display. Strings that carry markup are shown as their text, as the preview does. */
	private static Object value(LmsCourseDraft draft, String field) {
		return switch (field) {
			case "titleEn" -> draft.titleEn();
			case "titleBn" -> draft.titleBn();
			case "summaryEn" -> draft.summaryEn();
			case "summaryBn" -> draft.summaryBn();
			case "descriptionEn" -> draft.descriptionEn();
			case "descriptionBn" -> draft.descriptionBn();
			case "categoryId" -> draft.categoryId();
			case "coverUrl" -> draft.coverUrl();
			case "price" -> draft.price() == null ? null : draft.price().setScale(2, RoundingMode.HALF_UP);
			case "discountPercent" -> draft.discountPercent();
			case "discountAmount" -> draft.discountAmount() == null ? null : draft.discountAmount().setScale(2, RoundingMode.HALF_UP);
			case "discountEndsAt" -> draft.discountEndsAt();
			case "plannedClasses" -> draft.plannedClasses();
			case "plannedExams" -> draft.plannedExams();
			case "popular" -> draft.popular();
			case "graceDays" -> draft.graceDays();
			case "whatsappUrl" -> draft.whatsappUrl();
			default -> throw new IllegalArgumentException(field);
		};
	}

	private static String shown(Object value) {
		if (value == null) {
			return null;
		}
		if (value instanceof String text) {
			if (text.isBlank()) {
				return null;
			}
			if (text.startsWith("<")) {
				String plain = text.replaceAll("<[^>]+>", " ").replaceAll("\\s+", " ").trim();
				return plain.length() > 120 ? plain.substring(0, 120) : plain;
			}
			return text;
		}
		if (value instanceof BigDecimal amount) {
			return amount.toPlainString();
		}
		return String.valueOf(value);
	}

	/** The named values of a change line, in the order given. */
	private static Map<String, String> params(String... pairs) {
		Map<String, String> out = new LinkedHashMap<>();
		for (int i = 0; i < pairs.length; i += 2) {
			out.put(pairs[i], pairs[i + 1]);
		}
		return out;
	}

	/** One line of the change list (types.ts {@code LmsChange}). */
	public record Change(String key, Map<String, String> params, String before, String after) {
	}

}
