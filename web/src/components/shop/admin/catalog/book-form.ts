import type { Availability, BookInput, Lang, Price, StaffBook } from "@/lib/api/shop/types";

/**
 * The book editor's fields as the form holds them: text and numbers as typed. `bookInputFromForm` turns them into the request
 * (contracts 3.3, BookInput). Prices and dates are checked here, so the server's refusals are rare.
 */
export type BookForm = {
  title: string;
  subtitle: string;
  language: Lang;
  categoryId: string;
  writerIds: string[];
  tagIds: string[];
  publisher: string;
  edition: string;
  publishedYear: string;
  updatedUpto: string;
  pages: string;
  isbn: string;
  weightGrams: string;
  aliases: string;
  description: string;
  contents: string;
  listPrice: string;
  salePrice: string;
  saleStartsAt: string;
  saleEndsAt: string;
  studentPrice: string;
  own: boolean;
  stockCounted: boolean;
  /** The starting count. Used only when counting starts; later changes go through the stock dialog. */
  stockQty: string;
  lowStockLevel: string;
  manualInStock: boolean;
};

/** Used for the preview when a book does not set its own low level (the shop's default is set in settings). */
export const PREVIEW_LOW_STOCK = 3;

export type FieldCode = "required" | "number" | "wholeNumber" | "negative" | "saleTooHigh" | "datesOrder";

export type BookFormErrors = Partial<Record<keyof BookForm, FieldCode>>;

const text = (value: string | null | undefined): string => value ?? "";

/** A date from the API, as the Dhaka day (YYYY-MM-DD). Sale dates come back as instants, section dates as days. */
export function dhakaDay(value: string | null | undefined): string {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(
    new Date(value),
  );
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

/** Today's day in Dhaka (YYYY-MM-DD), for the preview's sale dates. */
export function dhakaToday(now: Date = new Date()): string {
  return dhakaDay(now.toISOString());
}

export function emptyBookForm(): BookForm {
  return {
    title: "",
    subtitle: "",
    language: "BN",
    categoryId: "",
    writerIds: [],
    tagIds: [],
    publisher: "",
    edition: "",
    publishedYear: "",
    updatedUpto: "",
    pages: "",
    isbn: "",
    weightGrams: "",
    aliases: "",
    description: "",
    contents: "",
    listPrice: "",
    salePrice: "",
    saleStartsAt: "",
    saleEndsAt: "",
    studentPrice: "",
    own: false,
    stockCounted: false,
    stockQty: "",
    lowStockLevel: "",
    manualInStock: false,
  };
}

/** The form for a saved book. `null` gives an empty form for a new book. */
export function formFromBook(book: StaffBook | null | undefined): BookForm {
  if (!book) return emptyBookForm();
  return {
    title: book.title,
    subtitle: text(book.subtitle),
    language: book.language,
    categoryId: text(book.categoryId),
    writerIds: [...book.writerIds],
    tagIds: [...book.tagIds],
    publisher: text(book.publisher),
    edition: text(book.edition),
    publishedYear: book.publishedYear == null ? "" : String(book.publishedYear),
    updatedUpto: text(book.updatedUpto),
    pages: book.pages == null ? "" : String(book.pages),
    isbn: text(book.isbn),
    weightGrams: book.weightGrams == null ? "" : String(book.weightGrams),
    aliases: text(book.aliases),
    description: text(book.description),
    contents: text(book.contents),
    listPrice: String(book.listPrice),
    salePrice: book.salePrice == null ? "" : String(book.salePrice),
    saleStartsAt: dhakaDay(book.saleStartsAt),
    saleEndsAt: dhakaDay(book.saleEndsAt),
    studentPrice: book.studentPrice == null ? "" : String(book.studentPrice),
    own: book.own,
    stockCounted: book.stockQty != null,
    stockQty: "",
    lowStockLevel: book.lowStockLevel == null ? "" : String(book.lowStockLevel),
    manualInStock: book.manualInStock,
  };
}

/** A number as typed, or null when the box is blank or not a number. */
export function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function wholeOrNull(value: string): number | null {
  const parsed = numberOrNull(value);
  return parsed != null && Number.isInteger(parsed) ? parsed : null;
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** The field problems in the form, by field. An empty result means the form can be sent. */
export function validateBookForm(form: BookForm): BookFormErrors {
  const errors: BookFormErrors = {};
  if (!form.title.trim()) errors.title = "required";

  const list = numberOrNull(form.listPrice);
  if (form.listPrice.trim() === "" || list == null) errors.listPrice = "required";
  else if (list < 0) errors.listPrice = "negative";

  const sale = numberOrNull(form.salePrice);
  if (form.salePrice.trim() !== "" && sale == null) errors.salePrice = "number";
  else if (sale != null && sale < 0) errors.salePrice = "negative";
  else if (sale != null && list != null && sale >= list) errors.salePrice = "saleTooHigh";

  if (form.saleStartsAt && form.saleEndsAt && form.saleEndsAt < form.saleStartsAt) errors.saleEndsAt = "datesOrder";

  const student = numberOrNull(form.studentPrice);
  if (form.studentPrice.trim() !== "" && student == null) errors.studentPrice = "number";
  else if (student != null && student < 0) errors.studentPrice = "negative";

  if (form.publishedYear.trim() && wholeOrNull(form.publishedYear) == null) errors.publishedYear = "wholeNumber";
  if (form.pages.trim() && wholeOrNull(form.pages) == null) errors.pages = "wholeNumber";
  if (form.weightGrams.trim() && wholeOrNull(form.weightGrams) == null) errors.weightGrams = "wholeNumber";
  if (form.stockQty.trim() && wholeOrNull(form.stockQty) == null) errors.stockQty = "wholeNumber";
  if (form.lowStockLevel.trim() && wholeOrNull(form.lowStockLevel) == null) errors.lowStockLevel = "wholeNumber";
  return errors;
}

/**
 * The request body. `startCount` is true only when a book with no count gets one: then the starting count goes in, and later
 * counts are changed through the stock moves. `canEditPrices` false keeps the prices as the book had them.
 */
export function bookInputFromForm(form: BookForm, options: { startCount: boolean }): BookInput {
  return {
    title: form.title.trim(),
    subtitle: textOrNull(form.subtitle),
    language: form.language,
    categoryId: textOrNull(form.categoryId),
    writerIds: form.writerIds,
    tagIds: form.tagIds,
    publisher: textOrNull(form.publisher),
    edition: textOrNull(form.edition),
    publishedYear: wholeOrNull(form.publishedYear),
    updatedUpto: textOrNull(form.updatedUpto),
    pages: wholeOrNull(form.pages),
    isbn: textOrNull(form.isbn),
    description: textOrNull(form.description),
    contents: textOrNull(form.contents),
    aliases: textOrNull(form.aliases),
    listPrice: numberOrNull(form.listPrice) ?? 0,
    salePrice: numberOrNull(form.salePrice),
    saleStartsAt: textOrNull(form.saleStartsAt),
    saleEndsAt: textOrNull(form.saleEndsAt),
    studentPrice: numberOrNull(form.studentPrice),
    weightGrams: wholeOrNull(form.weightGrams),
    own: form.own,
    stockCounted: form.stockCounted,
    stockQty: options.startCount && form.stockCounted ? wholeOrNull(form.stockQty) : null,
    manualInStock: form.manualInStock,
    lowStockLevel: wholeOrNull(form.lowStockLevel),
  };
}

/** The card's price as the shop will show it: a sale counts only while its dates hold. Campaigns are not known here. */
export function previewPrice(form: BookForm, today: string): Price {
  const list = numberOrNull(form.listPrice) ?? 0;
  const sale = numberOrNull(form.salePrice);
  const saleOn =
    sale != null &&
    sale >= 0 &&
    sale < list &&
    (!form.saleStartsAt || form.saleStartsAt <= today) &&
    (!form.saleEndsAt || form.saleEndsAt >= today);
  const price = saleOn && sale != null ? sale : list;
  const discountPercent = list > 0 && price < list ? Math.floor(((list - price) / list) * 100) : 0;
  return { price, listPrice: list, discountPercent, source: saleOn ? "SALE" : "LIST", endsAt: null };
}

/**
 * The stock line for the card. A counted book uses its count (the current one, or the starting count being typed); a book
 * without a count uses the in-stock flag.
 */
export function previewAvailability(
  form: BookForm,
  currentCount: number | null,
): { availability: Availability; stockLeft: number | null } {
  if (!form.stockCounted) {
    return { availability: form.manualInStock ? "IN_STOCK" : "OUT_OF_STOCK", stockLeft: null };
  }
  const count = currentCount ?? wholeOrNull(form.stockQty) ?? 0;
  const low = wholeOrNull(form.lowStockLevel) ?? PREVIEW_LOW_STOCK;
  if (count <= 0) return { availability: "OUT_OF_STOCK", stockLeft: null };
  if (count <= low) return { availability: "LOW", stockLeft: count };
  return { availability: "IN_STOCK", stockLeft: null };
}

/** Whether the form differs from the saved values (`baseline` is the JSON of the form when it was last saved or loaded). */
export function formKey(form: BookForm): string {
  return JSON.stringify(form);
}

/** A Bangla letter or sign anywhere in the text (U+0980–U+09FF). */
export function hasBanglaLetter(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * The two names sent for a new writer (CONTRACTS 3.10). The typed name goes to the column of its script; the optional name in the
 * other language goes to the other column, or is blank when empty (the API fills a blank one from the other).
 */
export function writerNamesFrom(typed: string, other: string): { nameEn: string; nameBn: string } {
  const first = typed.trim();
  const second = other.trim();
  return hasBanglaLetter(first) ? { nameEn: second, nameBn: first } : { nameEn: first, nameBn: second };
}
