import type { StaffNotification, StaffNotificationPayload } from "@/lib/api/exam/staff-notifications";
import type { Locale } from "@/i18n/locale-context";
import { formatDate, formatMoney, pickTitle, formatNumber } from "@/lib/format";

/** The translate function the screens pass in: a key and its parameters. */
export type Translate = (key: string, params?: Record<string, string | number>) => string;

const METHODS = new Set(["CASH", "BANK", "BKASH", "NAGAD", "ROCKET"]);
const CHANGES = new Set(["ADDED", "UPDATED", "REMOVED", "PREFERRED"]);
const KNOWN_KINDS = new Set([
  "PAYOUT_ACCOUNT_CHANGED",
  "MARKING_PUBLISHED_OWED",
  "MARKING_PUBLISHED_EARNED",
  "PAYMENT_RECORDED",
  "PAYMENT_VOIDED",
  "SALARY_DUE_SOON",
  "SALARY_OVERDUE",
  "MARKING_UNPAID_REMINDER",
  "EXAM_ASSIGNED",
  "EXAM_UNASSIGNED",
  "EXAM_RATE_CHANGED",
  "EXAM_PAY_TERMS_CHANGED",
  "INSTALLMENT_PAYMENT_RECORDED",
  "INSTALLMENT_DUE_SOON",
  "INSTALLMENT_OVERDUE",
  "ADMISSION_SUBMITTED",
  "ADMISSION_RESUBMITTED",
  "ADMISSION_READY",
  "ADMISSION_RETURNED",
  "ADMISSION_ONBOARDED",
  "OFFLINE_PAYMENT_PENDING",
  "OFFLINE_PAYMENT_APPROVED",
  "OFFLINE_PAYMENT_REJECTED",
  "OFFLINE_FEE_OVERDUE",
  "OFFLINE_CLASSES_TO_SETTLE",
  "OFFLINE_CLASSES_OVERDUE",
  "OFFLINE_ENTRIES_DECIDED",
  "PAYMENT_EDIT_PENDING",
  "PAYMENT_EDIT_FINALIZED",
  "PAYMENT_EDIT_REJECTED",
  "COURSE_CHANGES_WAITING",
  "COURSE_QUESTION",
  "COURSE_PAYMENT_TO_REVIEW",
  "BOOK_ORDER_NEW",
  "BOOK_STOCK_LOW",
  "BOOK_REFUND_DUE",
  "BOOK_REVIEW_WAITING",
  "ACTIVITY_BOOK_REFUND",
  "ACTIVITY_OFFLINE_SALE_VOIDED",
  "ACTIVITY_BOOK_PRICE",
  "ACTIVITY_SET_PRICE",
  "ACTIVITY_BULK_PRICE",
  "ACTIVITY_DISCOUNT",
  "ACTIVITY_SHOP_SETTINGS",
  "ACTIVITY_DAILY_SUMMARY",
]);

/** A payload value as text: empty for a missing value. */
function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/** A payload value as a count. A missing or non-number value counts as 0. */
function count(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** A payload amount in taka for the language, or empty when it is missing. */
function money(value: unknown, locale: Locale): string {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  return formatMoney(typeof value === "number" ? value : text(value), locale) ?? "";
}

/** "৳500 → ৳450" style pairs for each price that changed, joined with "; ". Empty when nothing changed. */
function priceChanges(payload: StaffNotificationPayload, t: Translate, locale: Locale): string {
  const pairs: Array<[string, unknown, unknown]> = [
    ["staffNotifications.priceList", payload.previousListPrice, payload.listPrice],
    ["staffNotifications.priceSale", payload.previousSalePrice, payload.salePrice],
    ["staffNotifications.priceStudent", payload.previousStudentPrice, payload.studentPrice],
  ];
  return pairs
    .filter(([, before, after]) => changed(before, after))
    .map(([key, before, after]) =>
      t(key, {
        from: money(before, locale) || t("staffNotifications.priceNone"),
        to: money(after, locale) || t("staffNotifications.priceNone"),
      }),
    )
    .join("; ");
}

/** Whether a price changed: 500 and "500.00" are the same; a missing price differs from any number. */
function changed(before: unknown, after: unknown): boolean {
  const empty = (value: unknown) => value === null || value === undefined || value === "";
  if (empty(before) || empty(after)) {
    return empty(before) !== empty(after);
  }
  return Number(before) !== Number(after);
}

/** "1 sheet" or "10 sheets" in the language. */
function sheets(value: unknown, t: Translate): string {
  const n = count(value);
  return n === 1 ? t("staffNotifications.sheetsOne") : t("staffNotifications.sheetsMany", { count: n });
}

/** The exam's title in the language, from the two title fields the payload carries. */
function examTitle(payload: StaffNotificationPayload, locale: Locale): string {
  return pickTitle(
    { titleEn: text(payload.examTitleEn) || null, titleBn: text(payload.examTitleBn) || null },
    locale,
  );
}

/** The student's name in an installment notice, or a plain word when the payload leaves it out. */
function studentLabel(payload: StaffNotificationPayload, t: Translate): string {
  return text(payload.studentName) || t("staffNotifications.kind.NO_NAME");
}

/** The item's title in the language for an installment notice, or a plain phrase when both titles are missing. */
function itemLabel(payload: StaffNotificationPayload, locale: Locale, t: Translate): string {
  const title = pickTitle(
    { titleEn: text(payload.titleEn) || null, titleBn: text(payload.titleBn) || null },
    locale,
  );
  return title || t("staffNotifications.kind.NO_TITLE");
}

/** A period such as "2026-11" as a month and year in the language. Anything else is shown as it came. */
export function monthLabel(period: unknown, locale: Locale): string {
  const match = /^(\d{4})-(\d{2})$/.exec(text(period));
  if (!match) {
    return text(period);
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 15));
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    date,
  );
}

/** A date such as "2026-12-05" in the language. */
function dayLabel(value: unknown, locale: Locale): string {
  const raw = text(value);
  return raw ? formatDate(raw, locale) : "";
}

/** The method as the API names it ("Bank transfer", "bKash"), read as a key. An unknown method is shown as it came. */
function methodLabel(value: unknown, t: Translate): string {
  const key = text(value).toUpperCase().replace(/s+/g, "");
  const method = key === "BANKTRANSFER" ? "BANK" : key;
  return METHODS.has(method) ? t(`staffNotifications.method.${method}`) : text(value);
}

/** The person in an admission or fee notice, or a plain word when the payload leaves the name out. */
function personLabel(payload: StaffNotificationPayload, t: Translate): string {
  return text(payload.personName) || t("staffNotifications.kind.NO_NAME");
}

function changeLabel(value: unknown, t: Translate): string {
  const change = text(value).toUpperCase();
  return CHANGES.has(change) ? t(`staffNotifications.change.${change}`) : t("staffNotifications.change.other");
}

/**
 * The sentence for one notification, in the language. The text comes from its kind and its payload; a kind this screen does
 * not know gets the generic sentence, so a kind added later still reads. Nothing here shows an account number.
 */
export function notificationText(
  notification: Pick<StaffNotification, "kind" | "payload">,
  t: Translate,
  locale: Locale,
): string {
  const { kind, payload } = notification;
  if (!KNOWN_KINDS.has(kind)) {
    return t("staffNotifications.kind.UNKNOWN");
  }
  switch (kind) {
    case "PAYOUT_ACCOUNT_CHANGED":
      return t("staffNotifications.kind.PAYOUT_ACCOUNT_CHANGED", {
        person: text(payload.personName),
        change: changeLabel(payload.change, t),
      });
    case "MARKING_PUBLISHED_OWED":
      return t("staffNotifications.kind.MARKING_PUBLISHED_OWED", {
        exam: examTitle(payload, locale),
        person: text(payload.personName),
        sheets: sheets(payload.sheets, t),
        amount: money(payload.amount, locale),
        balance: money(payload.balance, locale),
      });
    case "MARKING_PUBLISHED_EARNED":
      return t("staffNotifications.kind.MARKING_PUBLISHED_EARNED", {
        exam: examTitle(payload, locale),
        sheets: sheets(payload.sheets, t),
        amount: money(payload.amount, locale),
      });
    case "PAYMENT_RECORDED":
      return t("staffNotifications.kind.PAYMENT_RECORDED", {
        amount: money(payload.amount, locale),
        method: methodLabel(payload.method, t),
      });
    case "PAYMENT_VOIDED":
      return t("staffNotifications.kind.PAYMENT_VOIDED", {
        amount: money(payload.amount, locale),
        method: methodLabel(payload.method, t),
      });
    case "SALARY_DUE_SOON":
    case "SALARY_OVERDUE":
      return t(`staffNotifications.kind.${kind}`, {
        person: text(payload.personName),
        month: monthLabel(payload.period, locale),
        amount: money(payload.amount, locale),
        date: dayLabel(payload.dueOn, locale),
      });
    case "MARKING_UNPAID_REMINDER":
      return t("staffNotifications.kind.MARKING_UNPAID_REMINDER", {
        person: text(payload.personName),
        amount: money(payload.amount, locale),
        days: count(payload.days),
      });
    case "INSTALLMENT_PAYMENT_RECORDED":
      // Paid in full reads differently from part paid, so each has its own sentence.
      return t(
        count(payload.due) > 0
          ? "staffNotifications.kind.INSTALLMENT_PAYMENT_RECORDED"
          : "staffNotifications.kind.INSTALLMENT_PAYMENT_RECORDED_FULL",
        {
          student: studentLabel(payload, t),
          item: itemLabel(payload, locale, t),
          amount: money(payload.amount, locale),
          due: money(payload.due, locale),
        },
      );
    case "INSTALLMENT_DUE_SOON":
    case "INSTALLMENT_OVERDUE":
      return t(`staffNotifications.kind.${kind}`, {
        student: studentLabel(payload, t),
        item: itemLabel(payload, locale, t),
        amount: money(payload.amount, locale),
        date: dayLabel(payload.dueOn, locale),
      });
    case "ADMISSION_SUBMITTED":
    case "ADMISSION_RESUBMITTED":
    case "ADMISSION_READY":
    case "ADMISSION_RETURNED":
    case "ADMISSION_ONBOARDED":
      return t(`staffNotifications.kind.${kind}`, { student: personLabel(payload, t) });
    case "OFFLINE_PAYMENT_PENDING":
    case "OFFLINE_PAYMENT_APPROVED":
      return t(`staffNotifications.kind.${kind}`, {
        student: personLabel(payload, t),
        amount: money(payload.amount, locale),
        method: methodLabel(payload.method, t),
      });
    case "OFFLINE_PAYMENT_REJECTED":
      return t("staffNotifications.kind.OFFLINE_PAYMENT_REJECTED", {
        student: personLabel(payload, t),
        amount: money(payload.amount, locale),
        method: methodLabel(payload.method, t),
        reason: text(payload.reason) || "—",
      });
    case "OFFLINE_FEE_OVERDUE":
      return t("staffNotifications.kind.OFFLINE_FEE_OVERDUE", {
        student: personLabel(payload, t),
        amount: money(payload.amount, locale),
        date: dayLabel(payload.dueOn, locale),
      });
    case "OFFLINE_CLASSES_TO_SETTLE": {
      // The Master Admin's notice also carries the entries waiting for approval; that is a second sentence after the first.
      const settle = t("staffNotifications.kind.OFFLINE_CLASSES_TO_SETTLE", { count: count(payload.count) });
      return payload.waiting === undefined || payload.waiting === null
        ? settle
        : `${settle} ${t("staffNotifications.kind.OFFLINE_ENTRIES_WAITING", { waiting: count(payload.waiting) })}`;
    }
    case "OFFLINE_CLASSES_OVERDUE":
      return t("staffNotifications.kind.OFFLINE_CLASSES_OVERDUE", { count: count(payload.count) });
    case "OFFLINE_ENTRIES_DECIDED":
      return t("staffNotifications.kind.OFFLINE_ENTRIES_DECIDED", {
        approved: count(payload.approved),
        rejected: count(payload.rejected),
      });
    case "PAYMENT_EDIT_PENDING":
    case "PAYMENT_EDIT_FINALIZED":
      return t(`staffNotifications.kind.${kind}`, { person: personLabel(payload, t), amount: money(payload.amount, locale) });
    case "PAYMENT_EDIT_REJECTED":
      return t("staffNotifications.kind.PAYMENT_EDIT_REJECTED", {
        person: personLabel(payload, t),
        amount: money(payload.amount, locale),
        reason: text(payload.reason) || "—",
      });
    case "COURSE_CHANGES_WAITING":
      return t("staffNotifications.kind.COURSE_CHANGES_WAITING", { course: courseLabel(payload, locale) });
    case "COURSE_QUESTION":
      return t("staffNotifications.kind.COURSE_QUESTION", { person: personLabel(payload, t), course: courseLabel(payload, locale) });
    case "COURSE_PAYMENT_TO_REVIEW":
      return t("staffNotifications.kind.COURSE_PAYMENT_TO_REVIEW", { person: personLabel(payload, t), amount: money(payload.amount, locale) });
    case "BOOK_ORDER_NEW":
      return t("staffNotifications.kind.BOOK_ORDER_NEW", { orderNo: text(payload.orderNo), amount: money(payload.amount, locale) });
    case "BOOK_STOCK_LOW":
      return t("staffNotifications.kind.BOOK_STOCK_LOW", { bookTitle: text(payload.bookTitle), count: formatNumber(count(payload.count), locale) });
    case "BOOK_REFUND_DUE":
      return t("staffNotifications.kind.BOOK_REFUND_DUE", { orderNo: text(payload.orderNo), amount: money(payload.amount, locale) });
    case "BOOK_REVIEW_WAITING":
      return t("staffNotifications.kind.BOOK_REVIEW_WAITING", { bookTitle: text(payload.bookTitle), rating: formatNumber(count(payload.rating), locale) });
    case "ACTIVITY_BOOK_REFUND":
      return t("staffNotifications.kind.ACTIVITY_BOOK_REFUND", { person: personLabel(payload, t), orderNo: text(payload.orderNo), amount: money(payload.amount, locale) });
    case "ACTIVITY_OFFLINE_SALE_VOIDED":
      return t("staffNotifications.kind.ACTIVITY_OFFLINE_SALE_VOIDED", { person: personLabel(payload, t), saleCode: text(payload.saleCode), amount: money(payload.amount, locale), reason: text(payload.reason) });
    case "ACTIVITY_BOOK_PRICE":
      return t("staffNotifications.kind.ACTIVITY_BOOK_PRICE", { person: personLabel(payload, t), title: text(payload.title), changes: priceChanges(payload, t, locale) });
    case "ACTIVITY_SET_PRICE":
      return t("staffNotifications.kind.ACTIVITY_SET_PRICE", { person: personLabel(payload, t), title: text(payload.title), from: money(payload.previousPrice, locale), to: money(payload.price, locale) });
    case "ACTIVITY_BULK_PRICE":
      return payload.percent === null || payload.percent === undefined
        ? t("staffNotifications.kind.ACTIVITY_BULK_PRICE_CLEAR", { person: personLabel(payload, t), count: formatNumber(count(payload.count), locale) })
        : t("staffNotifications.kind.ACTIVITY_BULK_PRICE", { person: personLabel(payload, t), count: formatNumber(count(payload.count), locale), percent: formatNumber(count(payload.percent), locale) });
    case "ACTIVITY_DISCOUNT":
      return t(text(payload.change).toUpperCase() === "CREATED" ? "staffNotifications.kind.ACTIVITY_DISCOUNT_CREATED" : "staffNotifications.kind.ACTIVITY_DISCOUNT_UPDATED", { person: personLabel(payload, t), title: text(payload.title) });
    case "ACTIVITY_SHOP_SETTINGS": {
      const what = text(payload.what).toUpperCase();
      const key = what === "COURIER" || what === "COD_BLOCK" ? what : "SETTINGS";
      return t(`staffNotifications.kind.ACTIVITY_SHOP_SETTINGS_${key}`, { person: personLabel(payload, t) });
    }
    case "ACTIVITY_DAILY_SUMMARY":
      return t("staffNotifications.kind.ACTIVITY_DAILY_SUMMARY", {
        date: text(payload.date) ? formatDate(text(payload.date), locale) : "",
        income: money(payload.income, locale),
        examSales: money(payload.examSales, locale),
        courseSales: money(payload.courseSales, locale),
        bookSales: money(payload.bookSales, locale),
        offlineBookSales: money(payload.offlineBookSales, locale),
        offlineSaleCount: formatNumber(count(payload.offlineSaleCount), locale),
        refunds: money(payload.refunds, locale),
        booksPublished: formatNumber(count(payload.booksPublished), locale),
        restockWaiting: formatNumber(count(payload.restockWaiting), locale),
      });
    case "EXAM_ASSIGNED":
    case "EXAM_UNASSIGNED":
      return t(`staffNotifications.kind.${kind}`, { exam: examTitle(payload, locale) });
    case "EXAM_RATE_CHANGED":
      return t("staffNotifications.kind.EXAM_RATE_CHANGED", {
        exam: examTitle(payload, locale),
        from: money(payload.fromRate, locale),
        to: money(payload.toRate, locale),
      });
    case "EXAM_PAY_TERMS_CHANGED": {
      // The API leaves a missing marker or rate out of the payload; show "none" rather than an empty gap.
      const none = t("staffNotifications.kind.NO_MARKER");
      return t("staffNotifications.kind.EXAM_PAY_TERMS_CHANGED", {
        person: text(payload.personName),
        exam: examTitle(payload, locale),
        fromMarker: text(payload.previousMarkerName) || none,
        toMarker: text(payload.markerName) || none,
        from: money(payload.fromRate, locale) || none,
        to: money(payload.toRate, locale) || none,
      });
    }
    default:
      return t("staffNotifications.kind.UNKNOWN");
  }
}

/** Where a row leads: its staff page, or the notification list when the link is not a staff page. */
/** The course's title in the language, from the two title fields a course notification carries. */
function courseLabel(payload: StaffNotificationPayload, locale: Locale): string {
  return pickTitle({ titleEn: text(payload.courseTitleEn) || null, titleBn: text(payload.courseTitleBn) || null }, locale);
}

export function notificationHref(link: string): string {
  return link.startsWith("/staff/") ? link : "/staff/notifications";
}
