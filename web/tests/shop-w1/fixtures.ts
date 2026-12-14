import type { BookCard, BookDetail, BannerView, BookPage, DeliveryInfo, Facets, ShopHome } from "@/lib/api/shop/types";

/** Invented data shaped like docs/bookstore/orchestration/samples (contracts "As built": null fields are left out). */

export const delivery: DeliveryInfo = {
  insideFee: 60,
  outsideFee: 120,
  insideDaysEn: "1–2 days",
  insideDaysBn: "১–২ দিন",
  outsideDaysEn: "2–4 days",
  outsideDaysBn: "২–৪ দিন",
  codEnabled: true,
  codAdvance: true,
  pickupEnabled: true,
  pickupAddressEn: "Binodpur Bazar, Motihar, Rajshahi",
  pickupAddressBn: "বিনোদপুর বাজার, মতিহার, রাজশাহী",
  pickupHoursEn: "10 AM – 6 PM",
  pickupHoursBn: "সকাল ১০টা – সন্ধ্যা ৬টা",
};

export const saleBook: BookCard = {
  id: "c5e90e7b-f33a-4614-88ad-a0a94dfc9207",
  title: "The Code of Civil Procedure Explained",
  language: "BN",
  writers: [{ id: "48e9f39c-957f-4434-9925-5838c2258165", nameEn: "Sample Writer Karim", nameBn: "নমুনা লেখক করিম" }],
  publisher: "SYMAM LAW",
  coverUrl: "/api/v1/public/shop/books/c5e90e7b-f33a-4614-88ad-a0a94dfc9207/cover",
  price: { price: 560, listPrice: 650, discountPercent: 13, source: "SALE" },
  availability: "IN_STOCK",
  badges: ["NEW", "SALE", "OWN"],
  own: true,
  categoryId: "094c66b8-e5ac-4821-8114-fbc37a50dc81",
};

export const outOfStockBook: BookDetail = {
  ...saleBook,
  id: "21517283-1eff-4d36-b90d-44c67c20e8dc",
  title: "Evidence Act Made Clear",
  price: { price: 350, listPrice: 380, discountPercent: 7, source: "CAMPAIGN" },
  availability: "OUT_OF_STOCK",
  badges: ["NEW", "SALE", "OWN"],
  tags: [],
  images: [],
  sets: [],
  delivery,
  reviewsEnabled: false,
  description: "<p>An invented book for the tests.</p>",
  contents: "Introduction\nMain principles",
  updatedUpto: "December 2026",
  pages: 240,
  publishedYear: 2026,
  edition: "2nd edition",
};

export const inStockBook: BookDetail = {
  ...outOfStockBook,
  id: "b251c8b3-9fc9-4b85-ba35-4da87cbf1c2f",
  title: "Constitution of Bangladesh Primer",
  availability: "IN_STOCK",
  price: { price: 350, listPrice: 390, discountPercent: 10, source: "SALE" },
  description: null,
  contents: null,
};

export const emptyFacets: Facets = {
  categories: [{ id: "094c66b8-e5ac-4821-8114-fbc37a50dc81", titleEn: "Civil law", titleBn: "দেওয়ানি আইন", count: 5 }],
  tags: [],
  writers: [],
  publishers: [],
  languages: [],
  priceMin: 220,
  priceMax: 680,
  inStock: 13,
  onSale: 6,
  own: 9,
};

export function emptyBookPage(didYouMean?: string): BookPage {
  return {
    items: [],
    total: 0,
    page: 0,
    hasMore: false,
    facets: { ...emptyFacets, categories: [] },
    ...(didYouMean ? { didYouMean } : {}),
  };
}

export const banner = (id: string, titleEn: string, titleBn: string): BannerView => ({
  id,
  titleEn,
  titleBn,
  subtitleEn: `${titleEn} subtitle`,
  imageUrl: `/api/v1/public/shop/banners/${id}/image`,
  linkUrl: "https://example.com/offer",
});

export const home: ShopHome = {
  banners: [banner("ab6c25c2-7153-47f9-b541-325d69185455", "First banner", "প্রথম ব্যানার"), banner("00000000-0000-4000-8000-000000000002", "Second banner", "দ্বিতীয় ব্যানার")],
  sections: [],
  categories: [],
  tags: [],
  info: { ...delivery, reviewsEnabled: false, reviewsOnCards: false, homepageRow: false },
};
