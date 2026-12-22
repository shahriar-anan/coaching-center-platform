package com.coachingcenter.api.shop.store;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.coachingcenter.api.shop.ShopPricing;
import com.coachingcenter.api.shop.ShopSettings;

/**
 * The answers of the public catalogue and the storefront, and the staff storefront (contracts section 4). Field names are the JSON
 * names. Where the contract shows an intersection (such as {@code BookDetail = BookCard & {...}}) the record lists every field, so
 * the JSON is flat.
 */
public final class StoreViews {

	private StoreViews() {
	}

	public record WriterRef(UUID id, String nameEn, String nameBn) {
	}

	public record WriterDetail(UUID id, String nameEn, String nameBn, String aboutEn, String aboutBn) {
	}

	public record NamedRef(UUID id, String titleEn, String titleBn) {
	}

	/** A named thing with how many books it covers ({@code CategoryCount}, {@code TagCount} and the facets). */
	public record NamedCount(UUID id, String titleEn, String titleBn, long count) {
	}

	public record WriterCount(UUID id, String nameEn, String nameBn, long count) {
	}

	public record NameCount(String name, long count) {
	}

	public record LanguageCount(String value, long count) {
	}

	/** Average to one decimal, and how many approved reviews. */
	public record Rating(double average, long count) {
	}

	public record BookCard(UUID id, String title, String subtitle, String language, List<WriterRef> writers, String publisher,
			String coverUrl, ShopPricing.Price price, String availability, Integer stockLeft, List<String> badges, Rating rating,
			boolean own, UUID categoryId) {
	}

	public record ImageRef(UUID id, String url) {
	}

	public record SetBook(UUID id, String title, String coverUrl) {
	}

	/** A set: its price against the sum of its books' single prices. {@code listTotal} is that sum. */
	public record SetCard(UUID id, String titleEn, String titleBn, BigDecimal price, BigDecimal listTotal, BigDecimal save,
			List<SetBook> books, boolean available) {
	}

	public record DeliveryInfo(BigDecimal insideFee, BigDecimal outsideFee, BigDecimal freeFrom, String insideDaysEn,
			String insideDaysBn, String outsideDaysEn, String outsideDaysBn, boolean codEnabled, boolean codAdvance,
			boolean pickupEnabled, String pickupAddressEn, String pickupAddressBn, String pickupHoursEn, String pickupHoursBn) {

		public static DeliveryInfo of(ShopSettings.Values v) {
			return new DeliveryInfo(v.insideFee(), v.outsideFee(), v.freeFrom(), v.insideDaysEn(), v.insideDaysBn(), v.outsideDaysEn(),
					v.outsideDaysBn(), v.codEnabled(), v.codAdvance(), v.pickupEnabled(), v.pickupAddressEn(), v.pickupAddressBn(),
					v.pickupHoursEn(), v.pickupHoursBn());
		}
	}

	/** {@code DeliveryInfo} plus the review switches. */
	public record ShopInfo(BigDecimal insideFee, BigDecimal outsideFee, BigDecimal freeFrom, String insideDaysEn, String insideDaysBn,
			String outsideDaysEn, String outsideDaysBn, boolean codEnabled, boolean codAdvance, boolean pickupEnabled,
			String pickupAddressEn, String pickupAddressBn, String pickupHoursEn, String pickupHoursBn, boolean reviewsEnabled,
			boolean reviewsOnCards, boolean homepageRow, String homepageSectionId, String refundPolicyEn, String refundPolicyBn) {

		public static ShopInfo of(ShopSettings.Values v) {
			DeliveryInfo d = DeliveryInfo.of(v);
			return new ShopInfo(d.insideFee(), d.outsideFee(), d.freeFrom(), d.insideDaysEn(), d.insideDaysBn(), d.outsideDaysEn(),
					d.outsideDaysBn(), d.codEnabled(), d.codAdvance(), d.pickupEnabled(), d.pickupAddressEn(), d.pickupAddressBn(),
					d.pickupHoursEn(), d.pickupHoursBn(), v.reviewsEnabled(), v.reviewsOnCards(), v.homepageRow(),
					v.homepageSectionId() == null ? null : v.homepageSectionId().toString(), blankToNull(v.refundPolicyEn()),
					blankToNull(v.refundPolicyBn()));
		}

		/** The policy is left out of the answer when it is empty. */
		private static String blankToNull(String text) {
			return text == null || text.isBlank() ? null : text;
		}
	}

	public record BookDetail(UUID id, String title, String subtitle, String language, List<WriterRef> writers, String publisher,
			String coverUrl, ShopPricing.Price price, String availability, Integer stockLeft, List<String> badges, Rating rating,
			boolean own, UUID categoryId, NamedRef category, List<NamedRef> tags, String edition, Integer publishedYear,
			String updatedUpto, Integer pages, String isbn, String description, String contents, List<ImageRef> images,
			String sampleUrl, List<SetCard> sets, DeliveryInfo delivery, boolean reviewsEnabled) {
	}

	public record Facets(List<NamedCount> categories, List<NamedCount> tags, List<WriterCount> writers, List<NameCount> publishers,
			List<LanguageCount> languages, BigDecimal priceMin, BigDecimal priceMax, long inStock, long onSale, long own) {
	}

	public record BookPage(List<BookCard> items, long total, int page, boolean hasMore, Facets facets, String didYouMean) {
	}

	public record SuggestBook(UUID id, String title, String writers, String coverUrl) {
	}

	public record Suggestions(List<SuggestBook> books, List<WriterRef> writers, List<NamedRef> categories) {
	}

	public record Related(List<BookCard> boughtTogether, List<BookCard> byWriter, List<BookCard> inCategory) {
	}

	public record WriterPage(WriterDetail writer, List<BookCard> books) {
	}

	public record SetDetail(UUID id, String titleEn, String titleBn, BigDecimal price, BigDecimal listTotal, BigDecimal save,
			List<SetBook> books, boolean available, String descriptionEn, String descriptionBn, List<BookCard> booksFull) {
	}

	/** {@code seeAll} is a browse query string, such as {@code sort=NEWEST}; null for hand-picked and set sections. */
	public record SectionView(UUID id, String kind, String titleEn, String titleBn, List<BookCard> books, List<SetCard> sets,
			String seeAll) {
	}

	public record BannerView(UUID id, String titleEn, String titleBn, String subtitleEn, String subtitleBn, String imageUrl,
			String linkUrl) {
	}

	/** {@code bookCount} is how many books are on sale in all. */
	public record ShopHome(List<BannerView> banners, List<SectionView> sections, List<NamedCount> categories, List<NamedCount> tags,
			ShopInfo info, long bookCount) {
	}

	/** Staff: a section. {@code startsAt} and {@code endsAt} are Dhaka days (YYYY-MM-DD), both inclusive; null when open. */
	public record StaffSection(UUID id, String kind, String titleEn, String titleBn, UUID targetId, List<UUID> bookIds, int maxItems,
			boolean visible, String startsAt, String endsAt, int position) {
	}

	public record StaffBanner(UUID id, String titleEn, String titleBn, String subtitleEn, String subtitleBn, String imageUrl,
			String linkUrl, boolean visible, String startsAt, String endsAt, int position) {
	}

	public record SearchMiss(String query, long count, Instant lastAt) {
	}

	/** The body of a section save. */
	public record SectionInput(String kind, String titleEn, String titleBn, UUID targetId, List<UUID> bookIds, Integer maxItems,
			Boolean visible, String startsAt, String endsAt) {
	}

	/** The JSON part of a banner save; the picture comes as the {@code image} part. */
	public record BannerInput(String titleEn, String titleBn, String subtitleEn, String subtitleBn, String linkUrl, Boolean visible,
			String startsAt, String endsAt) {
	}

	/** The body of a reorder: the ids in their new order. */
	public record OrderInput(List<UUID> ids) {
	}

}
