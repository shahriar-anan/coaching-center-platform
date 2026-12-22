/**
 * Course money rules (docs/courses/course-feature-plan.md, sections 6 and 7) as plain functions. The API owns the same rules; the web
 * keeps these for the staff Pricing tab (what a student would pay, and the option checks on save) and for the tests.
 *
 * Days are Dhaka calendar days, `YYYY-MM-DD`.
 */
import type {
  LmsAccessRule,
  LmsEnrolmentStatus,
  LmsInstalmentView,
  LmsPaymentOption,
  LmsResolvedOption,
} from "@/lib/api/lms/types";

const DHAKA = "Asia/Dhaka";

/** Today in Dhaka. */
export function dhakaToday(now: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: DHAKA, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** The instant a Dhaka day ends (the next midnight in Dhaka), as ISO UTC. Access to a FIXED_DATE ends then. */
export function endOfDhakaDay(day: string): string {
  return new Date(Date.parse(`${addDays(day, 1)}T00:00:00+06:00`)).toISOString();
}

export function discountActive(percent: number | null, endsAt: string | null, now: number = Date.now()): boolean {
  // The API leaves a null field out of its JSON, so a missing value reads as null here too (`== null`).
  return percent != null && percent > 0 && (!endsAt || Date.parse(endsAt) > now);
}

/** Whether a course's discount (a percent or a taka amount) is on now: one is set and its end date has not passed. */
export function courseDiscountOn(
  draft: { discountPercent?: number | null; discountAmount?: number | null; discountEndsAt?: string | null },
  now: number = Date.now(),
): boolean {
  const set = draft.discountPercent != null || draft.discountAmount != null;
  return set && (!draft.discountEndsAt || Date.parse(draft.discountEndsAt) > now);
}

/** What a student pays in full now: the price, less the discount when it is on (instalments are never discounted, F3). */
export function courseFullPrice(
  draft: { price: number; discountPercent?: number | null; discountAmount?: number | null; discountEndsAt?: string | null },
  now: number = Date.now(),
): number {
  return courseDiscountOn(draft, now) ? discounted(draft.price, draft.discountPercent ?? null, draft.discountAmount ?? null) : draft.price;
}

/**
 * The discounted amount, in whole taka: a percent off, or a taka amount off when `fixed` is given (F3). Instalments are never
 * discounted, so this is only for the full price.
 */
export function discounted(amount: number, percent: number | null, fixed: number | null = null): number {
  if (fixed != null) return Math.max(0, amount - fixed);
  return percent ? Math.round((amount * (100 - percent)) / 100) : amount;
}

/**
 * An option as a student buying today gets it (section 7): parts scaled by the discount (whole taka, the remainder on the last part),
 * dates resolved, and fixed dates already past added to the first payment. Unavailable when every later date has passed.
 */
export function resolveOption(option: LmsPaymentOption, discountPercent: number | null, today: string): LmsResolvedOption {
  const sorted = [...option.parts].sort((a, b) => a.seq - b.seq);
  const listTotal = sorted.reduce((sum, part) => sum + part.amount, 0);
  const total = discounted(listTotal, discountPercent);
  const scaled = sorted.map((part) => discounted(part.amount, discountPercent));
  const spread = scaled.slice(0, -1).reduce((sum, amount) => sum + amount, 0);
  if (scaled.length > 0) scaled[scaled.length - 1] = total - spread;

  const resolved: { seq: number; amount: number; dueOn: string }[] = [];
  let folded = 0;
  sorted.forEach((part, index) => {
    const dueOn = index === 0 ? today : part.dueDate ?? addDays(today, part.dueDays ?? 0);
    if (index > 0 && dueOn <= today) {
      folded += scaled[index];
      return;
    }
    resolved.push({ seq: resolved.length + 1, amount: scaled[index], dueOn });
  });
  if (resolved.length > 0) resolved[0] = { ...resolved[0], amount: resolved[0].amount + folded };
  return {
    id: option.id,
    labelEn: option.labelEn,
    labelBn: option.labelBn,
    total,
    listTotal,
    parts: resolved,
    available: sorted.length < 2 || resolved.length > 1,
  };
}

/** The last day of access for an enrolment started on `startDay`, or null for no end. */
export function accessEndDay(rule: LmsAccessRule, startDay: string): string | null {
  if (rule.kind === "FIXED_DATE") return rule.endsOn;
  if (rule.kind === "DAYS" && rule.days) return addDays(startDay, rule.days - 1);
  return null;
}

/**
 * The longest an option can run, checked on save (section 7, rule 3): its last due day for a student buying on the last day the
 * course is sold, or for DAYS, against enrolment plus N days. Returns the option ids that break the access end.
 */
export function optionsPastAccess(options: LmsPaymentOption[], rule: LmsAccessRule, today: string): string[] {
  return options
    .filter((option) =>
      // The first part is paid at checkout whatever days it carries, so only the later parts can run past the end.
      [...option.parts].sort((a, b) => a.seq - b.seq).slice(option.parts.length > 1 ? 1 : 0).some((part) => {
        if (rule.kind === "NONE") return false;
        if (rule.kind === "DAYS") {
          const days = rule.days ?? 0;
          return part.dueDays != null ? part.dueDays >= days : part.dueDate != null && daysBetween(today, part.dueDate) >= days;
        }
        const end = rule.endsOn;
        if (!end) return false;
        const due = part.dueDate ?? addDays(today, part.dueDays ?? 0);
        return due > end;
      }),
    )
    .map((option) => option.id);
}

export type Standing = {
  paid: number;
  due: number;
  status: LmsEnrolmentStatus;
  instalments: LmsInstalmentView[];
  nextDue: { seq: number; amount: number; dueOn: string } | null;
  locksOn: string | null;
};

/**
 * Where an enrolment stands today (D7, section 6 rule 4). Payments fill the parts in order. Locked once the oldest part not fully
 * paid is more than `graceDays` past its due day. Ended once the access end has passed; revoked wins over everything.
 */
export function standing(input: {
  parts: { seq: number; amount: number; dueOn: string }[];
  paid: number;
  graceDays: number;
  accessEndsAt: string | null;
  revoked: boolean;
  today: string;
  now?: number;
}): Standing {
  const { parts, paid, graceDays, accessEndsAt, revoked, today } = input;
  const now = input.now ?? Date.now();
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  let left = paid;
  let nextDue: Standing["nextDue"] = null;
  const instalments: LmsInstalmentView[] = parts.map((part) => {
    const onPart = Math.max(0, Math.min(part.amount, left));
    left -= onPart;
    const uncovered = part.amount - onPart;
    if (uncovered > 0 && !nextDue) nextDue = { seq: part.seq, amount: uncovered, dueOn: part.dueOn };
    let state: LmsInstalmentView["state"];
    if (uncovered === 0) state = "PAID";
    else if (part.dueOn < today) state = "OVERDUE";
    else if (part.dueOn === today) state = "DUE";
    else if (daysBetween(today, part.dueOn) <= 3) state = "DUE_SOON";
    else state = onPart > 0 ? "PART_PAID" : "UPCOMING";
    return { seq: part.seq, amount: part.amount, dueOn: part.dueOn, paid: onPart, state };
  });
  const due = Math.max(0, total - paid);
  const next = nextDue as Standing["nextDue"];
  const locksOn = next ? addDays(next.dueOn, graceDays + 1) : null;
  let status: LmsEnrolmentStatus;
  if (revoked) status = "REVOKED";
  else if (accessEndsAt && Date.parse(accessEndsAt) <= now) status = "ENDED";
  else if (!next) status = "COMPLETED";
  else if (locksOn && locksOn <= today) status = "LOCKED";
  else if (next.dueOn < today) status = "OVERDUE";
  else if (daysBetween(today, next.dueOn) <= 3) status = "DUE_SOON";
  else status = "ACTIVE";
  return { paid, due, status, instalments, nextDue: next, locksOn };
}

/** True when the enrolment opens paid items. OVERDUE is still inside the grace days, so it stays open. */
export function opensPaidItems(status: LmsEnrolmentStatus): boolean {
  return status === "COMPLETED" || status === "ACTIVE" || status === "DUE_SOON" || status === "OVERDUE";
}
