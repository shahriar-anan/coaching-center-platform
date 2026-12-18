package com.coachingcenter.api.shop.store;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.coachingcenter.api.shop.ShopFiles;
import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSupport;
import com.coachingcenter.api.shop.store.BookBrowse.Filters;
import com.coachingcenter.api.shop.store.BookBrowse.Sort;
import com.coachingcenter.api.shop.store.BookCards.Row;
import com.coachingcenter.api.shop.store.StoreViews.BannerView;
import com.coachingcenter.api.shop.store.StoreViews.BookCard;
import com.coachingcenter.api.shop.store.StoreViews.SectionView;
import com.coachingcenter.api.shop.store.StoreViews.SetCard;
import com.coachingcenter.api.shop.store.StoreViews.ShopHome;

/**
 * The storefront: the banners and the sections of the home page (contracts 3.4). A section shows when it is visible and its days hold
 * today (Dhaka); it is filled by its rule, and a section with nothing to show is left out. The staff preview shows the same home for
 * any day, including the sections and banners that are not visible yet.
 */
@Service
public class StorefrontService {

	/** A section row: its kind, its title and its size. {@code target} is the category or tag of a CATEGORY or TAG section. */
	private record SectionRow(UUID id, String kind, String titleEn, String titleBn, UUID target, int maxItems) {
	}

	private record FileRef(String stored, String type) {
	}

	private final NamedParameterJdbcTemplate jdbc;

	private final BookCards cards;

	private final BookBrowse browse;

	private final BookPublicService catalogue;

	private final ShopFiles files;

	private final Clock clock;

	public StorefrontService(JdbcTemplate jdbc, BookCards cards, BookBrowse browse, BookPublicService catalogue, ShopFiles files,
			Clock clock) {
		this.jdbc = new NamedParameterJdbcTemplate(jdbc);
		this.cards = cards;
		this.browse = browse;
		this.catalogue = catalogue;
		this.files = files;
		this.clock = clock;
	}

	/** The home page today (Dhaka), with only what is visible. */
	@Transactional(readOnly = true)
	public ShopHome home(ShopPricing.Context ctx) {
		return build(StoreDays.today(clock), ctx, false);
	}

	/** The home page as it would show on {@code day}, including what is not visible yet (for the staff). */
	@Transactional(readOnly = true)
	public ShopHome preview(LocalDate day, ShopPricing.Context ctx) {
		return build(day, ctx, true);
	}

	/** A banner's picture, when the banner is visible. */
	@Transactional(readOnly = true)
	public ResponseEntity<InputStreamResource> bannerImage(UUID id) {
		List<FileRef> refs = jdbc.query("""
				select image_stored_name, image_content_type from shop_banners
				where id = :id and visible and deleted_at is null
				""", new MapSqlParameterSource("id", id), (rs, i) -> new FileRef(rs.getString(1), rs.getString(2)));
		if (refs.isEmpty()) {
			throw ShopSupport.notFound();
		}
		return files.image(refs.get(0).stored(), refs.get(0).type(), true);
	}

	private ShopHome build(LocalDate day, ShopPricing.Context ctx, boolean preview) {
		MapSqlParameterSource params = new MapSqlParameterSource("day", day).addValue("preview", preview);
		List<BannerView> banners = jdbc.query("""
				select id, title_en, title_bn, subtitle_en, subtitle_bn, link_url from shop_banners
				where deleted_at is null and (:preview or visible) and %s
				order by position, created_at, id
				""".formatted(StoreDays.holds("shop_banners")), params, (rs, i) -> {
			UUID id = rs.getObject("id", UUID.class);
			return new BannerView(id, rs.getString("title_en"), rs.getString("title_bn"), rs.getString("subtitle_en"),
					rs.getString("subtitle_bn"), "/api/v1/public/shop/banners/" + id + "/image", rs.getString("link_url"));
		});
		List<SectionRow> rows = jdbc.query("""
				select id, kind, title_en, title_bn, target_id, max_items from shop_sections
				where deleted_at is null and (:preview or visible) and %s
				order by position, created_at, id
				""".formatted(StoreDays.holds("shop_sections")), params, (rs, i) -> new SectionRow(
				rs.getObject("id", UUID.class), rs.getString("kind"), rs.getString("title_en"), rs.getString("title_bn"),
				rs.getObject("target_id", UUID.class), rs.getInt("max_items")));
		BookCards.Session session = cards.session(ctx);
		List<SectionView> sections = new ArrayList<>();
		for (SectionRow row : rows) {
			SectionView view = section(row, session, ctx);
			if (view != null) {
				sections.add(view);
			}
		}
		return new ShopHome(banners, sections, catalogue.categories(), catalogue.tags(), catalogue.info());
	}

	/** One section filled by its rule, or null when it has nothing to show. */
	private SectionView section(SectionRow row, BookCards.Session session, ShopPricing.Context ctx) {
		return switch (row.kind()) {
			case "NEW" -> books(row, session, ctx, Filters.none(), Sort.NEWEST, "sort=NEWEST");
			case "BEST" -> books(row, session, ctx, Filters.none().soldOnly(), Sort.BEST, "sort=BEST");
			case "SALE" -> books(row, session, ctx, filters(false, true, false), Sort.DISCOUNT, "sale=true");
			case "OWN" -> books(row, session, ctx, filters(false, false, true), Sort.NEWEST, "own=true");
			case "CATEGORY" -> row.target() == null ? null
					: books(row, session, ctx, categoryFilter(row.target()), Sort.NEWEST, "category=" + row.target());
			case "TAG" -> row.target() == null ? null
					: books(row, session, ctx, tagFilter(row.target()), Sort.NEWEST, "tag=" + row.target());
			case "MANUAL" -> manual(row, session);
			case "SETS" -> sets(row, ctx);
			default -> null;
		};
	}

	private SectionView books(SectionRow row, BookCards.Session session, ShopPricing.Context ctx, Filters filters, Sort sort,
			String seeAll) {
		List<BookCard> books = session.cards(browse.list(filters, sort, row.maxItems(), ctx));
		return books.isEmpty() ? null : new SectionView(row.id(), row.kind(), row.titleEn(), row.titleBn(), books, null, seeAll);
	}

	/** Hand-picked books in the order the staff gave, published ones only. */
	private SectionView manual(SectionRow row, BookCards.Session session) {
		List<Row> rows = jdbc.query("""
				select %s from shop_section_books sb
				join shop_books b on b.id = sb.book_id and %s
				where sb.section_id = :id
				order by sb.position, b.id
				limit :limit
				""".formatted(BookCards.COLUMNS, BookBrowse.BASE), new MapSqlParameterSource("id", row.id())
			.addValue("limit", row.maxItems()), (rs, i) -> Row.map(rs));
		List<BookCard> books = session.cards(rows);
		return books.isEmpty() ? null : new SectionView(row.id(), row.kind(), row.titleEn(), row.titleBn(), books, null, null);
	}

	/** The published sets, in the staff's order. */
	private SectionView sets(SectionRow row, ShopPricing.Context ctx) {
		List<UUID> ids = jdbc.queryForList("""
				select id from shop_sets where status = 'PUBLISHED' and deleted_at is null
				order by position, created_at, id limit :limit
				""", new MapSqlParameterSource("limit", row.maxItems()), UUID.class);
		List<SetCard> sets = catalogue.sets(ids, ctx);
		return sets.isEmpty() ? null : new SectionView(row.id(), row.kind(), row.titleEn(), row.titleBn(), null, sets, null);
	}

	private static Filters filters(boolean sold, boolean sale, boolean own) {
		return new Filters(null, null, null, null, null, null, null, null, false, sale, own, sold);
	}

	private static Filters categoryFilter(UUID category) {
		return new Filters(null, List.of(category), null, null, null, null, null, null, false, false, false, false);
	}

	private static Filters tagFilter(UUID tag) {
		return new Filters(null, null, List.of(tag), null, null, null, null, null, false, false, false, false);
	}

}
