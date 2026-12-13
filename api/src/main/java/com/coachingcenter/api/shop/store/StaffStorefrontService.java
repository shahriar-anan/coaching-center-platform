package com.coachingcenter.api.shop.store;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import com.coachingcenter.api.auth.permission.Permissions;
import com.coachingcenter.api.common.audit.AuditRecorder;
import com.coachingcenter.api.files.ExamImageStorage;
import com.coachingcenter.api.shop.ShopAccess;
import com.coachingcenter.api.shop.ShopErrors;
import com.coachingcenter.api.shop.ShopFiles;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.StoreViews.BannerInput;
import com.coachingcenter.api.shop.store.StoreViews.OrderInput;
import com.coachingcenter.api.shop.store.StoreViews.SearchMiss;
import com.coachingcenter.api.shop.store.StoreViews.SectionInput;
import com.coachingcenter.api.shop.store.StoreViews.StaffBanner;
import com.coachingcenter.api.shop.store.StoreViews.StaffSection;

/**
 * The staff side of the storefront: sections, banners, and the searches that found nothing (contracts 3.4). Showing an item to the
 * public needs {@code SHOP_PUBLISH}; an editor's save keeps the item's visibility as it was, so an editor can change the text of a
 * live section without taking it down, and cannot put a hidden one up.
 */
@Service
public class StaffStorefrontService {

	static final String SECTION = "SHOP_SECTION";

	static final String BANNER = "SHOP_BANNER";

	private static final Set<String> KINDS = Set.of("MANUAL", "NEW", "BEST", "SALE", "OWN", "CATEGORY", "TAG", "SETS");

	private static final int MAX_MANUAL_BOOKS = 200;

	private static final int DEFAULT_MAX_ITEMS = 12;

	private final NamedParameterJdbcTemplate jdbc;

	private final ShopAccess access;

	private final ShopFiles files;

	private final AuditRecorder audit;

	private final Clock clock;

	public StaffStorefrontService(JdbcTemplate jdbc, ShopAccess access, ShopFiles files, AuditRecorder audit, Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.access = access;
		this.files = files;
		this.audit = audit;
		this.clock = clock;
	}

	/** A section row as the list reads it. */
	private record SectionLine(UUID id, String kind, String titleEn, String titleBn, UUID target, int maxItems, boolean visible,
			Timestamp startsAt, Timestamp endsAt, int position) {
	}

	/** A checked section save. */
	private record Section(String kind, String titleEn, String titleBn, UUID targetId, List<UUID> bookIds, int maxItems,
			LocalDate startsAt, LocalDate endsAt) {
	}

	/** A checked banner save. */
	private record Banner(String titleEn, String titleBn, String subtitleEn, String subtitleBn, String linkUrl, boolean visible,
			LocalDate startsAt, LocalDate endsAt) {
	}

	// ---------------------------------------------------------------------------------------------------------------- sections

	@Transactional(readOnly = true)
	public List<StaffSection> sections() {
		return loadSections(null);
	}

	@Transactional
	public StaffSection createSection(SectionInput input) {
		Section section = checkSection(input);
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(clock.instant());
		boolean visible = access.has(Permissions.SHOP_PUBLISH) && Boolean.TRUE.equals(input.visible());
		jdbc.update("""
				insert into shop_sections (id, kind, title_en, title_bn, target_id, max_items, visible, starts_at, ends_at, position,
				    created_at, updated_at)
				values (:id, :kind, :titleEn, :titleBn, :target, :max, :visible, :starts, :ends,
				    (select coalesce(max(position), -1) + 1 from shop_sections where deleted_at is null), :now, :now)
				""", sectionParams(id, section).addValue("visible", visible).addValue("now", now));
		saveSectionBooks(id, section.bookIds());
		audit.record("SHOP_SECTION_CREATED", SECTION, id);
		return loadSections(id).get(0);
	}

	@Transactional
	public StaffSection updateSection(UUID id, SectionInput input) {
		Boolean wasVisible = visibility("shop_sections", id);
		Section section = checkSection(input);
		boolean visible = access.has(Permissions.SHOP_PUBLISH) ? Boolean.TRUE.equals(input.visible()) : wasVisible;
		int changed = jdbc.update("""
				update shop_sections set kind = :kind, title_en = :titleEn, title_bn = :titleBn, target_id = :target,
				    max_items = :max, visible = :visible, starts_at = :starts, ends_at = :ends, updated_at = :now
				where id = :id and deleted_at is null
				""", sectionParams(id, section).addValue("visible", visible).addValue("now", Timestamp.from(clock.instant())));
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		jdbc.update("delete from shop_section_books where section_id = :id", new MapSqlParameterSource("id", id));
		saveSectionBooks(id, section.bookIds());
		audit.record("SHOP_SECTION_UPDATED", SECTION, id);
		return loadSections(id).get(0);
	}

	@Transactional
	public void deleteSection(UUID id) {
		int changed = jdbc.update("update shop_sections set deleted_at = :now, updated_at = :now where id = :id and deleted_at is null",
				new MapSqlParameterSource("id", id).addValue("now", Timestamp.from(clock.instant())));
		if (changed == 0) {
			throw ShopSupport.notFound();
		}
		audit.record("SHOP_SECTION_DELETED", SECTION, id);
	}

	/** Sets the order of the listed sections to the order of the ids; the others keep their place after them. */
	@Transactional
	public List<StaffSection> orderSections(OrderInput input) {
		List<UUID> ids = orderIds(input);
		for (int i = 0; i < ids.size(); i++) {
			jdbc.update("update shop_sections set position = :position where id = :id and deleted_at is null",
					new MapSqlParameterSource("id", ids.get(i)).addValue("position", i));
		}
		audit.record("SHOP_SECTION_ORDERED", SECTION, null);
		return loadSections(null);
	}

	private Section checkSection(SectionInput input) {
		if (input == null) {
			throw ShopSupport.validation("section", "This is required.");
		}
		if (input.kind() == null || !KINDS.contains(input.kind())) {
			throw ShopSupport.validation("kind", "Choose a kind of section.");
		}
		String titleEn = ShopSupport.text(input.titleEn(), "titleEn", 200, true);
		String titleBn = ShopSupport.text(input.titleBn(), "titleBn", 200, true);
		int maxItems = input.maxItems() == null ? DEFAULT_MAX_ITEMS : input.maxItems();
		if (maxItems < 4 || maxItems > 24) {
			throw ShopSupport.validation("maxItems", "Use a number from 4 to 24.");
		}
		LocalDate startsAt = StoreDays.parse(input.startsAt(), "startsAt");
		LocalDate endsAt = StoreDays.parse(input.endsAt(), "endsAt");
		checkDays(startsAt, endsAt);
		UUID target = null;
		List<UUID> bookIds = List.of();
		switch (input.kind()) {
			case "CATEGORY" -> target = existingTarget(input.targetId(), "shop_categories");
			case "TAG" -> target = existingTarget(input.targetId(), "shop_tags");
			case "MANUAL" -> bookIds = checkBooks(input.bookIds());
			default -> {
				// The other kinds take no books and no target.
			}
		}
		return new Section(input.kind(), titleEn, titleBn, target, bookIds, maxItems, startsAt, endsAt);
	}

	private UUID existingTarget(UUID id, String table) {
		if (id == null) {
			throw ShopErrors.refuse("sectionNeedsTarget");
		}
		Boolean found = jdbc.queryForObject("select exists (select 1 from " + table + " where id = :id and deleted_at is null)",
				new MapSqlParameterSource("id", id), Boolean.class);
		if (!Boolean.TRUE.equals(found)) {
			throw ShopSupport.validation("targetId", "Choose one that exists.");
		}
		return id;
	}

	private List<UUID> checkBooks(List<UUID> ids) {
		if (ids == null || ids.isEmpty()) {
			throw ShopErrors.refuse("sectionNeedsBooks");
		}
		List<UUID> distinct = ids.stream().distinct().toList();
		if (distinct.size() > MAX_MANUAL_BOOKS) {
			throw ShopSupport.validation("bookIds", "Use at most " + MAX_MANUAL_BOOKS + " books.");
		}
		Integer found = jdbc.queryForObject("select count(*) from shop_books where id in (:ids) and deleted_at is null",
				new MapSqlParameterSource("ids", distinct), Integer.class);
		if (found == null || found != distinct.size()) {
			throw ShopSupport.validation("bookIds", "A book in the list does not exist.");
		}
		return distinct;
	}

	private void saveSectionBooks(UUID sectionId, List<UUID> bookIds) {
		for (int i = 0; i < bookIds.size(); i++) {
			jdbc.update("insert into shop_section_books (section_id, book_id, position) values (:section, :book, :position)",
					new MapSqlParameterSource("section", sectionId).addValue("book", bookIds.get(i)).addValue("position", i));
		}
	}

	private static MapSqlParameterSource sectionParams(UUID id, Section section) {
		return new MapSqlParameterSource("id", id).addValue("kind", section.kind()).addValue("titleEn", section.titleEn())
			.addValue("titleBn", section.titleBn()).addValue("target", section.targetId())
			.addValue("max", section.maxItems()).addValue("starts", StoreDays.start(section.startsAt()))
			.addValue("ends", StoreDays.end(section.endsAt()));
	}

	/** The sections, or one of them when an id is given (the list is then empty when it is missing). */
	private List<StaffSection> loadSections(UUID onlyId) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String filter = "";
		if (onlyId != null) {
			params.addValue("id", onlyId);
			filter = " and id = :id";
		}
		List<SectionLine> rows = jdbc.query("""
				select id, kind, title_en, title_bn, target_id, max_items, visible, starts_at, ends_at, position
				from shop_sections where deleted_at is null%s order by position, created_at, id
				""".formatted(filter), params, (rs, i) -> new SectionLine(rs.getObject("id", UUID.class), rs.getString("kind"),
				rs.getString("title_en"), rs.getString("title_bn"), rs.getObject("target_id", UUID.class), rs.getInt("max_items"),
				rs.getBoolean("visible"), rs.getTimestamp("starts_at"), rs.getTimestamp("ends_at"), rs.getInt("position")));
		Map<UUID, List<UUID>> books = new HashMap<>();
		if (!rows.isEmpty()) {
			jdbc.query("select section_id, book_id from shop_section_books where section_id in (:ids) order by section_id, position",
					new MapSqlParameterSource("ids", rows.stream().map(SectionLine::id).toList()), rs -> {
						books.computeIfAbsent(rs.getObject("section_id", UUID.class), key -> new ArrayList<>())
							.add(rs.getObject("book_id", UUID.class));
					});
		}
		return rows.stream().map(row -> new StaffSection(row.id(), row.kind(), row.titleEn(), row.titleBn(), row.target(),
				books.getOrDefault(row.id(), List.of()), row.maxItems(), row.visible(), StoreDays.format(row.startsAt()),
				StoreDays.format(row.endsAt()), row.position())).toList();
	}

	// ----------------------------------------------------------------------------------------------------------------- banners

	@Transactional(readOnly = true)
	public List<StaffBanner> banners() {
		return loadBanners(null);
	}

	@Transactional
	public StaffBanner createBanner(BannerInput input, MultipartFile image) {
		Banner banner = checkBanner(input);
		ExamImageStorage.StoredExamImage picture = files.storeImage(image, "image", null);
		UUID id = UUID.randomUUID();
		Timestamp now = Timestamp.from(clock.instant());
		boolean visible = access.has(Permissions.SHOP_PUBLISH) && banner.visible();
		jdbc.update("""
				insert into shop_banners (id, title_en, title_bn, subtitle_en, subtitle_bn, image_stored_name, image_content_type,
				    image_byte_size, link_url, visible, starts_at, ends_at, position, created_at, updated_at)
				values (:id, :titleEn, :titleBn, :subtitleEn, :subtitleBn, :stored, :type, :size, :link, :visible, :starts, :ends,
				    (select coalesce(max(position), -1) + 1 from shop_banners where deleted_at is null), :now, :now)
				""", bannerParams(id, banner).addValue("stored", picture.storedFileName()).addValue("type", picture.contentType())
			.addValue("size", picture.byteSize()).addValue("visible", visible).addValue("now", now));
		audit.record("SHOP_BANNER_CREATED", BANNER, id);
		return loadBanners(id).get(0);
	}

	/** A new picture is optional on an edit; the old one goes after the commit. */
	@Transactional
	public StaffBanner updateBanner(UUID id, BannerInput input, MultipartFile image) {
		Map<String, Object> current = currentBanner(id);
		Banner banner = checkBanner(input);
		String previous = (String) current.get("image_stored_name");
		ExamImageStorage.StoredExamImage picture = image == null || image.isEmpty() ? null
				: files.storeImage(image, "image", previous);
		boolean wasVisible = Boolean.TRUE.equals(current.get("visible"));
		boolean visible = access.has(Permissions.SHOP_PUBLISH) ? banner.visible() : wasVisible;
		jdbc.update("""
				update shop_banners set title_en = :titleEn, title_bn = :titleBn, subtitle_en = :subtitleEn, subtitle_bn = :subtitleBn,
				    image_stored_name = coalesce(:stored, image_stored_name), image_content_type = coalesce(:type, image_content_type),
				    image_byte_size = coalesce(:size, image_byte_size), link_url = :link, visible = :visible, starts_at = :starts,
				    ends_at = :ends, updated_at = :now
				where id = :id and deleted_at is null
				""", bannerParams(id, banner)
			.addValue("stored", picture == null ? null : picture.storedFileName())
			.addValue("type", picture == null ? null : picture.contentType())
			.addValue("size", picture == null ? null : picture.byteSize())
			.addValue("visible", visible).addValue("now", Timestamp.from(clock.instant())));
		audit.record("SHOP_BANNER_UPDATED", BANNER, id);
		return loadBanners(id).get(0);
	}

	/** Soft delete; the picture goes after the commit. */
	@Transactional
	public void deleteBanner(UUID id) {
		Map<String, Object> current = currentBanner(id);
		jdbc.update("update shop_banners set deleted_at = :now, updated_at = :now where id = :id and deleted_at is null",
				new MapSqlParameterSource("id", id).addValue("now", Timestamp.from(clock.instant())));
		files.remove((String) current.get("image_stored_name"));
		audit.record("SHOP_BANNER_DELETED", BANNER, id);
	}

	@Transactional
	public List<StaffBanner> orderBanners(OrderInput input) {
		List<UUID> ids = orderIds(input);
		for (int i = 0; i < ids.size(); i++) {
			jdbc.update("update shop_banners set position = :position where id = :id and deleted_at is null",
					new MapSqlParameterSource("id", ids.get(i)).addValue("position", i));
		}
		audit.record("SHOP_BANNER_ORDERED", BANNER, null);
		return loadBanners(null);
	}

	/** A banner's picture for the staff, drafts and hidden ones too. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> bannerImage(UUID id) {
		Map<String, Object> current = currentBanner(id);
		return files.image((String) current.get("image_stored_name"), (String) current.get("image_content_type"), false);
	}

	private Banner checkBanner(BannerInput input) {
		if (input == null) {
			throw ShopSupport.validation("banner", "This is required.");
		}
		String titleEn = ShopSupport.text(input.titleEn(), "titleEn", 200, true);
		String titleBn = ShopSupport.text(input.titleBn(), "titleBn", 200, true);
		String subtitleEn = ShopSupport.text(input.subtitleEn(), "subtitleEn", 300, false);
		String subtitleBn = ShopSupport.text(input.subtitleBn(), "subtitleBn", 300, false);
		String link = ShopSupport.text(input.linkUrl(), "linkUrl", 500, false);
		if (link != null && !(link.startsWith("/") && !link.startsWith("//")) && !link.startsWith("https://")) {
			throw ShopSupport.validation("linkUrl", "Use a path that starts with / or an https:// address.");
		}
		LocalDate startsAt = StoreDays.parse(input.startsAt(), "startsAt");
		LocalDate endsAt = StoreDays.parse(input.endsAt(), "endsAt");
		checkDays(startsAt, endsAt);
		return new Banner(titleEn, titleBn, subtitleEn, subtitleBn, link, Boolean.TRUE.equals(input.visible()), startsAt, endsAt);
	}

	private static MapSqlParameterSource bannerParams(UUID id, Banner banner) {
		return new MapSqlParameterSource("id", id).addValue("titleEn", banner.titleEn()).addValue("titleBn", banner.titleBn())
			.addValue("subtitleEn", banner.subtitleEn()).addValue("subtitleBn", banner.subtitleBn())
			.addValue("link", banner.linkUrl()).addValue("starts", StoreDays.start(banner.startsAt()))
			.addValue("ends", StoreDays.end(banner.endsAt()));
	}

	private Map<String, Object> currentBanner(UUID id) {
		List<Map<String, Object>> rows = jdbc.queryForList("""
				select image_stored_name, image_content_type, visible from shop_banners where id = :id and deleted_at is null
				""", new MapSqlParameterSource("id", id));
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private List<StaffBanner> loadBanners(UUID onlyId) {
		MapSqlParameterSource params = new MapSqlParameterSource();
		String filter = "";
		if (onlyId != null) {
			params.addValue("id", onlyId);
			filter = " and id = :id";
		}
		return jdbc.query("""
				select id, title_en, title_bn, subtitle_en, subtitle_bn, link_url, visible, starts_at, ends_at, position
				from shop_banners where deleted_at is null%s order by position, created_at, id
				""".formatted(filter), params, (rs, i) -> {
			UUID id = rs.getObject("id", UUID.class);
			return new StaffBanner(id, rs.getString("title_en"), rs.getString("title_bn"), rs.getString("subtitle_en"),
					rs.getString("subtitle_bn"), "/api/v1/staff/shop/banners/" + id + "/image", rs.getString("link_url"),
					rs.getBoolean("visible"), StoreDays.format(rs.getTimestamp("starts_at")),
					StoreDays.format(rs.getTimestamp("ends_at")), rs.getInt("position"));
		});
	}

	// ------------------------------------------------------------------------------------------------------------- searches

	/** The searches that found nothing, the most asked first (the top 50). */
	@Transactional(readOnly = true)
	public List<SearchMiss> misses() {
		return jdbc.query("""
				select query, count, last_at from shop_search_misses order by count desc, last_at desc, query limit 50
				""", new MapSqlParameterSource(), (rs, i) -> new SearchMiss(rs.getString("query"), rs.getLong("count"),
				rs.getTimestamp("last_at").toInstant()));
	}

	@Transactional
	public void dismissMiss(String query) {
		jdbc.update("delete from shop_search_misses where query = :query", new MapSqlParameterSource("query", query));
		audit.record("SHOP_SEARCH_MISS_DISMISSED", "SHOP_SEARCH_MISS", null);
	}

	// ---------------------------------------------------------------------------------------------------------------- helpers

	private Boolean visibility(String table, UUID id) {
		List<Boolean> rows = jdbc.queryForList("select visible from " + table + " where id = :id and deleted_at is null",
				new MapSqlParameterSource("id", id), Boolean.class);
		if (rows.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return rows.get(0);
	}

	private static void checkDays(LocalDate startsAt, LocalDate endsAt) {
		if (startsAt != null && endsAt != null && endsAt.isBefore(startsAt)) {
			throw ShopSupport.validation("endsAt", "The last day is before the first day.");
		}
	}

	/** The ids of a reorder, without repeats, in their order. */
	private static List<UUID> orderIds(OrderInput input) {
		if (input == null || input.ids() == null) {
			throw ShopSupport.validation("ids", "This is required.");
		}
		return input.ids().stream().distinct().toList();
	}

}
