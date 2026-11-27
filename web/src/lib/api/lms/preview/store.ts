/**
 * The preview's fake API (stage U). It answers the course paths the hooks call, from sample data kept in local storage, with the
 * rules of the plan. It exists so the screens can be judged before the API is built; stage 7 deletes it.
 */
import { ApiError } from "@/lib/api/errors";
import {
  accessEndDay,
  addDays,
  dhakaToday,
  discountActive,
  discounted,
  endOfDhakaDay,
  opensPaidItems,
  optionsPastAccess,
  resolveOption,
  standing,
  type Standing,
} from "@/lib/api/lms/money";
import { encodePlayToken } from "@/lib/api/lms/play-token";
import type {
  LmsAnnouncement,
  LmsChange,
  LmsCourseCard,
  LmsCourseDetail,
  LmsCourseDraft,
  LmsEnrolmentView,
  LmsGrantRequest,
  LmsItemDetail,
  LmsItemDraft,
  LmsItemState,
  LmsItemView,
  LmsMyCourse,
  LmsOrderRequest,
  LmsOrderResult,
  LmsOrderStarted,
  LmsPayment,
  LmsPlay,
  LmsProgressReport,
  LmsQuestion,
  LmsRecordPayment,
  LmsReview,
  LmsRoutineRow,
  LmsSectionView,
  LmsStaffCourse,
  LmsStaffCourseRow,
  LmsStaffEnrolment,
  LmsStaffEnrolmentRow,
  LmsStaffQuestion,
  LmsWatchRow,
  LmsYoutubeCheck,
  PriceView,
} from "@/lib/api/lms/types";
import { samplePdf } from "./sample-pdf";
import { previewState, type PreviewScenario } from "./scenario";
import {
  DB_VERSION,
  DEMO_COURSE,
  ME,
  seedDb,
  type CourseRecord,
  type Db,
  type EnrolmentRecord,
  type PaymentRecord,
  type QuestionRecord,
} from "./seed";

const KEY = "lms-preview-db";
/** The staff account the preview's Instructor role stands for. */
const PREVIEW_INSTRUCTOR_USER = "user-ins-1";

type StoredDb = Db & { appliedScenario?: PreviewScenario };

let cache: StoredDb | null = null;

function load(): StoredDb {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as StoredDb) : null;
    cache = parsed && parsed.version === DB_VERSION ? parsed : seedDb();
  } catch {
    cache = seedDb();
  }
  return cache;
}

function save(db: StoredDb) {
  cache = db;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* storage full or blocked: the change holds until reload */
  }
}

/** Back to the sample data as first made. */
export function resetPreviewData() {
  cache = seedDb();
  save(cache);
}

/* ------------------------------------------------------------------ errors */

function fail(status: number, code: string, message: string): never {
  throw new ApiError({ code, message, timestamp: new Date().toISOString(), requestId: "preview" }, status);
}

/** A refusal the screens show as text: `message` is an i18n key under courses.errors. */
function refuse(messageKey: string): never {
  fail(409, "PREVIEW_REFUSED", messageKey);
}

function notFound(): never {
  fail(404, "RESOURCE_NOT_FOUND", "Not found");
}

function requireRole(...roles: string[]) {
  if (!roles.includes(previewState().role)) fail(403, "ACCESS_DENIED", "courses.errors.forbidden");
}

/* ------------------------------------------------------------------ scenario */

function signedIn(): boolean {
  return previewState().scenario !== "VISITOR";
}

/** Rebuilds the sample student's enrolment on the demo course when the preview bar's state changes. */
function applyScenario(db: StoredDb) {
  const scenario = previewState().scenario;
  if (db.appliedScenario === scenario) return;
  const today = dhakaToday();
  const course = db.courses.find((c) => c.id === DEMO_COURSE)!;
  const old = db.enrolments.filter((e) => e.courseId === DEMO_COURSE && e.studentId === ME).map((e) => e.id);
  db.enrolments = db.enrolments.filter((e) => !old.includes(e.id));
  db.payments = db.payments.filter((p) => !old.includes(p.enrolmentId));
  db.appliedScenario = scenario;
  if (scenario === "VISITOR" || scenario === "SIGNED_IN") {
    save(db);
    return;
  }
  const startAgo: Record<string, number> = { PAID: 10, INSTALMENT_OK: 5, DUE_SOON: 28, GRACE: 31, LOCKED: 35, ENDED: 200 };
  const start = addDays(today, -startAgo[scenario]);
  const full = scenario === "PAID" || scenario === "ENDED";
  const parts = full
    ? [{ seq: 1, amount: 5400, dueOn: start }]
    : [
        { seq: 1, amount: 1980, dueOn: start },
        { seq: 2, amount: 1980, dueOn: addDays(start, 30) },
        { seq: 3, amount: 1980, dueOn: addDays(start, 60) },
      ];
  const enrolment: EnrolmentRecord = {
    id: `enr-me-${scenario.toLowerCase()}`,
    courseId: DEMO_COURSE,
    studentId: ME,
    source: "ORDER",
    plan: full ? "FULL" : "INSTALMENT",
    agreedTotal: parts.reduce((sum, part) => sum + part.amount, 0),
    parts,
    startedAt: new Date(Date.parse(`${start}T11:00:00+06:00`)).toISOString(),
    accessEndsAt: scenario === "ENDED" ? endOfDhakaDay(addDays(today, -1)) : endOfDhakaDay(course.live.access.endsOn ?? addDays(today, 180)),
    revokedAt: null,
  };
  db.enrolments.push(enrolment);
  addPayment(db, enrolment, parts[0].amount, "SSLCOMMERZ", start, null);
  // Some watching, so the progress bars and "Continue" have something to show.
  const classes = course.live.sections.flatMap((s) => s.items).filter((i) => i.kind === "CLASS");
  db.progress[ME] = db.progress[ME] ?? {};
  if (!db.progress[ME][classes[0].id]) {
    db.progress[ME][classes[0].id] = { seconds: [[0, (classes[0].durationMinutes ?? 30) * 60]], done: true, openedAt: new Date().toISOString() };
    db.progress[ME][classes[1].id] = { seconds: [[0, 900]], done: false, openedAt: new Date().toISOString() };
  }
  save(db);
}

function db(): StoredDb {
  const data = load();
  applyScenario(data);
  return data;
}

/* ------------------------------------------------------------------ helpers */

function course(data: Db, id: string): CourseRecord {
  return data.courses.find((c) => c.id === id) ?? notFound();
}

function liveCourse(data: Db, id: string): CourseRecord {
  const record = course(data, id);
  if (record.status === "DRAFT") notFound();
  return record;
}

function items(draft: LmsCourseDraft): LmsItemDraft[] {
  return draft.sections.flatMap((section) => section.items);
}

function findItem(data: Db, itemId: string): { record: CourseRecord; item: LmsItemDraft; sectionId: string } {
  for (const record of data.courses) {
    for (const section of record.live.sections) {
      const item = section.items.find((i) => i.id === itemId);
      if (item) return { record, item, sectionId: section.id };
    }
  }
  notFound();
}

function paidOn(data: Db, enrolmentId: string): number {
  return data.payments
    .filter((p) => p.enrolmentId === enrolmentId && !p.voidedAt)
    .reduce((sum, p) => sum + (p.refund ? -p.amount : p.amount), 0);
}

function standingOf(data: Db, enrolment: EnrolmentRecord): Standing {
  const record = course(data, enrolment.courseId);
  return standing({
    parts: enrolment.parts,
    paid: paidOn(data, enrolment.id),
    graceDays: record.live.graceDays,
    accessEndsAt: enrolment.accessEndsAt,
    revoked: Boolean(enrolment.revokedAt),
    today: dhakaToday(),
  });
}

function myEnrolment(data: Db, courseId: string): EnrolmentRecord | null {
  if (!signedIn()) return null;
  return data.enrolments.find((e) => e.courseId === courseId && e.studentId === ME && !e.revokedAt) ?? null;
}

function watched(data: Db, studentId: string, item: LmsItemDraft): { percent: number; done: boolean; opened: boolean } {
  const record = data.progress[studentId]?.[item.id];
  if (!record) return { percent: 0, done: false, opened: false };
  const length = (item.durationMinutes ?? 0) * 60;
  const covered = record.seconds.reduce((sum, [a, b]) => sum + (b - a), 0);
  const percent = item.kind === "CLASS" && length > 0 ? Math.min(100, Math.round((covered / length) * 100)) : record.done ? 100 : 0;
  return { percent, done: record.done, opened: true };
}

function itemState(item: LmsItemDraft, enrolStanding: Standing | null): LmsItemState {
  if (item.availableFrom && Date.parse(item.availableFrom) > Date.now()) return "SOON";
  if (item.free) return signedIn() ? "OPEN" : "SIGN_IN";
  if (!enrolStanding) return signedIn() ? "BUY" : "BUY";
  if (opensPaidItems(enrolStanding.status)) return "OPEN";
  if (enrolStanding.status === "LOCKED") return "OVERDUE";
  if (enrolStanding.status === "ENDED") return "ENDED";
  return "BUY";
}

function itemView(data: Db, item: LmsItemDraft, sectionId: string, enrolStanding: Standing | null): LmsItemView {
  const progress = signedIn() ? watched(data, ME, item) : { percent: 0, done: false };
  return {
    id: item.id,
    sectionId,
    kind: item.kind,
    titleEn: item.titleEn,
    titleBn: item.titleBn,
    free: item.free,
    availableFrom: item.availableFrom,
    durationMinutes: item.durationMinutes,
    live: item.live,
    // Students never get YouTube's own thumbnail URL: it names the video (section 8). The API serves its stored copy.
    thumbnailUrl: null,
    exam: item.exam,
    pdf: item.pdf ? { name: item.pdf.name, byteSize: item.pdf.byteSize, downloadable: item.pdf.downloadable } : null,
    state: itemState(item, enrolStanding),
    done: progress.done,
    watchedPercent: progress.percent,
  };
}

function sectionsView(data: Db, draft: LmsCourseDraft, enrolStanding: Standing | null): LmsSectionView[] {
  return draft.sections.map((section) => ({
    id: section.id,
    titleEn: section.titleEn,
    titleBn: section.titleBn,
    items: section.items.map((item) => itemView(data, item, section.id, enrolStanding)),
  }));
}

function pricing(draft: LmsCourseDraft): PriceView {
  if (draft.price <= 0) {
    return { price: 0, discountPercent: null, discountEndsAt: null, effectivePrice: 0, free: true, moduleOnly: false };
  }
  const active = discountActive(draft.discountPercent, draft.discountEndsAt);
  return {
    price: draft.price,
    discountPercent: active ? draft.discountPercent : null,
    discountEndsAt: active ? draft.discountEndsAt : null,
    effectivePrice: active ? discounted(draft.price, draft.discountPercent) : draft.price,
    free: false,
    moduleOnly: false,
  };
}

function ratings(data: Db, courseId: string) {
  const approved = data.reviews.filter((r) => r.courseId === courseId && r.status === "APPROVED");
  const count = approved.length;
  return { ratingCount: count, ratingAverage: count ? Math.round((approved.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : null };
}

function card(data: Db, record: CourseRecord): LmsCourseCard {
  const draft = record.live;
  const all = items(draft);
  const enrolment = myEnrolment(data, record.id);
  return {
    id: record.id,
    titleEn: draft.titleEn,
    titleBn: draft.titleBn,
    summaryEn: draft.summaryEn,
    summaryBn: draft.summaryBn,
    coverUrl: draft.coverUrl,
    categoryId: draft.categoryId,
    pricing: pricing(draft),
    instalments: draft.price > 0 && draft.paymentOptions.length > 0,
    popular: draft.popular,
    ...ratings(data, record.id),
    classCount: all.filter((i) => i.kind === "CLASS").length,
    examCount: all.filter((i) => i.kind === "EXAM").length,
    materialCount: all.filter((i) => i.kind === "MATERIAL").length + all.reduce((s, i) => s + i.attachments.length, 0),
    totalMinutes: all.reduce((s, i) => s + (i.kind === "CLASS" ? i.durationMinutes ?? 0 : 0), 0),
    instructors: draft.instructorIds
      .map((id) => data.instructors.find((i) => i.id === id))
      .filter((i): i is NonNullable<typeof i> => Boolean(i))
      .map((i) => ({ id: i.id, nameEn: i.nameEn, nameBn: i.nameBn, photoUrl: i.photoUrl })),
    favourite: signedIn() && data.favourites.includes(record.id),
    enrolled: Boolean(enrolment),
  };
}

function enrolmentView(data: Db, enrolment: EnrolmentRecord): LmsEnrolmentView {
  const s = standingOf(data, enrolment);
  const record = course(data, enrolment.courseId);
  const all = items(record.live).filter((i) => i.kind !== "EXAM");
  return {
    id: enrolment.id,
    courseId: enrolment.courseId,
    source: enrolment.source,
    plan: enrolment.plan,
    status: s.status,
    agreedTotal: enrolment.agreedTotal,
    paid: s.paid,
    due: s.due,
    startedAt: enrolment.startedAt,
    accessEndsAt: enrolment.accessEndsAt,
    instalments: s.instalments,
    nextDue: s.nextDue,
    locksOn: s.locksOn,
    progress: { done: all.filter((i) => watched(data, enrolment.studentId, i).done).length, total: all.length },
  };
}

function routine(draft: LmsCourseDraft): LmsRoutineRow[] {
  const rows: LmsRoutineRow[] = [];
  for (const item of items(draft)) {
    const when = item.kind === "EXAM" ? item.exam?.liveAt ?? item.availableFrom : item.availableFrom;
    if (when) rows.push({ itemId: item.id, kind: item.kind, titleEn: item.titleEn, titleBn: item.titleBn, at: when, live: item.live });
  }
  return rows.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function detail(data: Db, record: CourseRecord): LmsCourseDetail {
  const draft = record.live;
  const enrolment = myEnrolment(data, record.id);
  const s = enrolment ? standingOf(data, enrolment) : null;
  const today = dhakaToday();
  const active = discountActive(draft.discountPercent, draft.discountEndsAt);
  const enrolled = Boolean(enrolment);
  return {
    ...card(data, record),
    descriptionEn: draft.descriptionEn,
    descriptionBn: draft.descriptionBn,
    instructorsFull: draft.instructorIds
      .map((id) => data.instructors.find((i) => i.id === id))
      .filter((i): i is NonNullable<typeof i> => Boolean(i)),
    sections: sectionsView(data, draft, s),
    routine: routine(draft),
    routinePdf: draft.routinePdf ? { name: draft.routinePdf.name, byteSize: draft.routinePdf.byteSize } : null,
    options:
      draft.price > 0
        ? draft.paymentOptions.map((o) => resolveOption(o, active ? draft.discountPercent : null, today)).filter((o) => o.available)
        : [],
    access: draft.access,
    graceDays: draft.graceDays,
    whatsappUrl: enrolled ? draft.whatsappUrl : null,
    announcements: enrolled
      ? data.announcements
          .filter((a) => a.courseId === record.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(({ courseId: _courseId, ...a }) => a)
      : [],
    enrolment: enrolment ? enrolmentView(data, enrolment) : null,
    signedIn: signedIn(),
    canReview: enrolled && !data.reviews.some((r) => r.courseId === record.id && r.studentId === ME),
  };
}

function receipt(data: Db): string {
  data.receiptSeq += 1;
  return `CR-${data.receiptSeq}`;
}

function addPayment(
  data: Db,
  enrolment: EnrolmentRecord,
  amount: number,
  method: PaymentRecord["method"],
  paidOnDay: string,
  by: { name: string; role: "MASTER_ADMIN" | "SYSTEM_ADMIN" } | null,
  reference: string | null = null,
): PaymentRecord {
  const payment: PaymentRecord = {
    id: `pay-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`,
    enrolmentId: enrolment.id,
    amount,
    method,
    reference: reference ?? (method === "SSLCOMMERZ" ? `SSL${Date.now().toString().slice(-8)}` : null),
    paidOn: paidOnDay,
    receiptNo: receipt(data),
    recordedBy: by?.name ?? null,
    recordedByRole: by?.role ?? null,
    reviewStatus: by?.role === "SYSTEM_ADMIN" ? "TO_REVIEW" : "NONE",
    voidedAt: null,
    voidReason: null,
    refund: false,
  };
  data.payments.push(payment);
  return payment;
}

function paymentView(data: Db, payment: PaymentRecord): LmsPayment {
  const enrolment = data.enrolments.find((e) => e.id === payment.enrolmentId)!;
  const record = course(data, enrolment.courseId);
  return {
    id: payment.id,
    enrolmentId: payment.enrolmentId,
    courseId: record.id,
    courseTitleEn: record.live.titleEn,
    courseTitleBn: record.live.titleBn,
    amount: payment.amount,
    method: payment.method,
    reference: payment.reference,
    paidOn: payment.paidOn,
    receiptNo: payment.receiptNo,
    recordedBy: payment.recordedBy,
    recordedByRole: payment.recordedByRole,
    reviewStatus: payment.reviewStatus,
    voidedAt: payment.voidedAt,
    voidReason: payment.voidReason,
    refund: payment.refund,
  };
}

function studentName(data: Db, studentId: string) {
  return data.students.find((s) => s.id === studentId) ?? { id: studentId, name: "Student", phone: "" };
}

function staffName(): { name: string; role: "MASTER_ADMIN" | "SYSTEM_ADMIN" | "INSTRUCTOR" } {
  const role = previewState().role;
  return { role, name: role === "MASTER_ADMIN" ? "Master Admin" : role === "SYSTEM_ADMIN" ? "System Admin" : "Adv. Rafiqul Islam" };
}

/* ------------------------------------------------------------------ change list */

const FIELDS: (keyof LmsCourseDraft)[] = [
  "titleEn",
  "titleBn",
  "summaryEn",
  "summaryBn",
  "descriptionEn",
  "descriptionBn",
  "categoryId",
  "coverUrl",
  "price",
  "discountPercent",
  "discountEndsAt",
  "popular",
  "graceDays",
  "whatsappUrl",
];

function shown(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && value.startsWith("<")) return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  return String(value);
}

export function changeList(data: Db, live: LmsCourseDraft, staged: LmsCourseDraft): LmsChange[] {
  const out: LmsChange[] = [];
  for (const field of FIELDS) {
    if (JSON.stringify(live[field]) !== JSON.stringify(staged[field])) {
      let before = shown(live[field]);
      let after = shown(staged[field]);
      if (field === "categoryId") {
        before = data.categories.find((c) => c.id === live.categoryId)?.titleEn ?? null;
        after = data.categories.find((c) => c.id === staged.categoryId)?.titleEn ?? null;
      }
      out.push({ key: `fields.${field}`, before, after });
    }
  }
  if (JSON.stringify(live.access) !== JSON.stringify(staged.access)) {
    out.push({ key: "fields.access", before: accessText(live), after: accessText(staged) });
  }
  if (JSON.stringify(live.instructorIds) !== JSON.stringify(staged.instructorIds)) {
    const names = (ids: string[]) => ids.map((id) => data.instructors.find((i) => i.id === id)?.nameEn ?? id).join(", ");
    out.push({ key: "fields.instructors", before: names(live.instructorIds) || null, after: names(staged.instructorIds) || null });
  }
  if (JSON.stringify(live.paymentOptions) !== JSON.stringify(staged.paymentOptions)) {
    const text = (d: LmsCourseDraft) => d.paymentOptions.map((o) => `${o.labelEn}: ${o.parts.map((p) => p.amount).join(" + ")}`).join("; ");
    out.push({ key: "fields.paymentOptions", before: text(live) || null, after: text(staged) || null });
  }
  if (JSON.stringify(live.routinePdf) !== JSON.stringify(staged.routinePdf)) {
    out.push({ key: "fields.routinePdf", before: live.routinePdf?.name ?? null, after: staged.routinePdf?.name ?? null });
  }
  const liveSections = new Map(live.sections.map((s) => [s.id, s]));
  const stagedSections = new Map(staged.sections.map((s) => [s.id, s]));
  for (const section of staged.sections) {
    const before = liveSections.get(section.id);
    if (!before) out.push({ key: "sectionAdded", params: { title: section.titleEn } });
    else if (before.titleEn !== section.titleEn || before.titleBn !== section.titleBn)
      out.push({ key: "sectionRenamed", before: before.titleEn, after: section.titleEn });
  }
  for (const section of live.sections) {
    if (!stagedSections.has(section.id)) out.push({ key: "sectionRemoved", params: { title: section.titleEn } });
  }
  const liveOrder = live.sections.filter((s) => stagedSections.has(s.id)).map((s) => s.id).join();
  const stagedOrder = staged.sections.filter((s) => liveSections.has(s.id)).map((s) => s.id).join();
  if (liveOrder !== stagedOrder) out.push({ key: "sectionsReordered" });
  const liveItems = new Map(items(live).map((i) => [i.id, i]));
  const stagedItems = new Map(items(staged).map((i) => [i.id, i]));
  for (const section of staged.sections) {
    section.items.forEach((item) => {
      const before = liveItems.get(item.id);
      if (!before) {
        out.push({ key: "itemAdded", params: { title: item.titleEn, section: section.titleEn } });
        return;
      }
      const changed = (Object.keys(item) as (keyof LmsItemDraft)[]).filter((k) => JSON.stringify(item[k]) !== JSON.stringify(before[k]));
      if (changed.length) out.push({ key: "itemChanged", params: { title: item.titleEn, fields: changed.join(", ") } });
    });
  }
  for (const item of items(live)) {
    if (!stagedItems.has(item.id)) out.push({ key: "itemRemoved", params: { title: item.titleEn } });
  }
  const order = (d: LmsCourseDraft) => d.sections.map((s) => `${s.id}:${s.items.filter((i) => liveItems.has(i.id) && stagedItems.has(i.id)).map((i) => i.id).join()}`).join("|");
  if (order(live) !== order(staged) && !out.some((c) => c.key === "sectionsReordered")) out.push({ key: "itemsReordered" });
  return out;
}

function accessText(d: LmsCourseDraft): string {
  if (d.access.kind === "FIXED_DATE") return `until ${d.access.endsOn}`;
  if (d.access.kind === "DAYS") return `${d.access.days} days`;
  return "no end";
}

function staffCourse(data: Db, record: CourseRecord): LmsStaffCourse {
  const enrolled = data.enrolments.filter((e) => e.courseId === record.id && !e.revokedAt).length;
  return {
    id: record.id,
    status: record.status,
    publishedAt: record.publishedAt,
    live: record.live,
    staged: record.staged,
    stagedBy: record.stagedBy,
    stagedAt: record.stagedAt,
    changes: record.staged ? changeList(data, record.live, record.staged) : [],
    enrolled,
    deletable: record.status === "DRAFT" && data.enrolments.every((e) => e.courseId !== record.id),
  };
}

function instructorUsers(data: Db, draft: LmsCourseDraft): string[] {
  return draft.instructorIds
    .map((id) => data.instructors.find((i) => i.id === id)?.userId)
    .filter((id): id is string => Boolean(id));
}

function canSeeCourse(data: Db, record: CourseRecord): boolean {
  return previewState().role !== "INSTRUCTOR" || instructorUsers(data, record.live).includes(PREVIEW_INSTRUCTOR_USER);
}

function validateDraft(draft: LmsCourseDraft) {
  if (!draft.titleEn.trim() || !draft.titleBn.trim()) refuse("courses.errors.titleRequired");
  if (draft.price < 0) refuse("courses.errors.priceNegative");
  if (draft.price === 0 && draft.paymentOptions.length > 0) refuse("courses.errors.optionsNeedPrice");
  for (const option of draft.paymentOptions) {
    if (option.parts.length < 2) refuse("courses.errors.optionTwoParts");
    if (option.parts.some((p) => p.amount <= 0)) refuse("courses.errors.partAmount");
    if (option.parts.slice(1).some((p) => p.dueDays === null && !p.dueDate)) refuse("courses.errors.partDate");
  }
  if (optionsPastAccess(draft.paymentOptions, draft.access, dhakaToday()).length) refuse("courses.errors.optionPastAccess");
  if (draft.discountPercent !== null && (draft.discountPercent < 1 || draft.discountPercent > 99)) refuse("courses.errors.discount");
  if (draft.access.kind === "FIXED_DATE" && !draft.access.endsOn) refuse("courses.errors.accessDate");
  if (draft.access.kind === "DAYS" && !(draft.access.days && draft.access.days > 0)) refuse("courses.errors.accessDays");
}

/* ------------------------------------------------------------------ orders */

function completeOrder(data: Db, tranId: string) {
  const order = data.orders.find((o) => o.tranId === tranId);
  if (!order || order.status !== "INITIATED") return;
  const record = course(data, order.courseId);
  const today = dhakaToday();
  let enrolment = order.enrolmentId ? data.enrolments.find((e) => e.id === order.enrolmentId) ?? null : null;
  if (!enrolment) {
    const end = accessEndDay(record.live.access, today);
    const active = discountActive(record.live.discountPercent, record.live.discountEndsAt);
    let parts: EnrolmentRecord["parts"];
    if (order.purpose === "INSTALMENT" && order.optionId) {
      const option = record.live.paymentOptions.find((o) => o.id === order.optionId)!;
      parts = resolveOption(option, active ? record.live.discountPercent : null, today).parts;
    } else {
      parts = [{ seq: 1, amount: order.amount, dueOn: today }];
    }
    enrolment = {
      id: `enr-${tranId}`,
      courseId: record.id,
      studentId: ME,
      source: "ORDER",
      plan: order.purpose === "INSTALMENT" ? "INSTALMENT" : "FULL",
      agreedTotal: parts.reduce((s, p) => s + p.amount, 0),
      parts,
      startedAt: new Date().toISOString(),
      accessEndsAt: end ? endOfDhakaDay(end) : null,
      revokedAt: null,
    };
    data.enrolments.push(enrolment);
    order.enrolmentId = enrolment.id;
  }
  const payment = addPayment(data, enrolment, order.amount, "SSLCOMMERZ", today, null, tranId);
  order.status = "SUCCEEDED";
  order.receiptNo = payment.receiptNo;
}

/* ------------------------------------------------------------------ the router */

type Init = { method?: string; body?: unknown };

type Handler = (match: string[], body: unknown, query: URLSearchParams, data: StoredDb) => unknown;

const routes: [string, RegExp, Handler][] = [];

function route(method: string, pattern: string, handler: Handler) {
  routes.push([method, new RegExp(`^${pattern.replace(/\{[a-zA-Z]+\}/g, "([^/]+)")}$`), handler]);
}

/* public and student */

route("GET", "/api/v1/lms/categories", (_m, _b, _q, data) =>
  data.categories
    .map((c) => ({ ...c, courseCount: data.courses.filter((x) => x.status === "PUBLISHED" && x.live.categoryId === c.id).length }))
    .filter((c) => c.courseCount > 0)
    .sort((a, b) => a.position - b.position),
);

route("GET", "/api/v1/lms/courses", (_m, _b, query, data) => {
  const category = query.get("category");
  const q = (query.get("q") ?? "").toLowerCase().trim();
  return data.courses
    .filter((c) => c.status === "PUBLISHED")
    .filter((c) => !category || c.live.categoryId === category)
    .filter((c) => !q || `${c.live.titleEn} ${c.live.titleBn} ${c.live.summaryEn} ${c.live.summaryBn}`.toLowerCase().includes(q))
    .map((c) => card(data, c));
});

route("GET", "/api/v1/lms/courses/{id}", ([id], _b, _q, data) => {
  const record = liveCourse(data, id);
  if (record.status === "ARCHIVED" && !myEnrolment(data, id)) notFound();
  return detail(data, record);
});

route("GET", "/api/v1/lms/courses/{id}/reviews", ([id], _b, _q, data): LmsReview[] =>
  data.reviews
    .filter((r) => r.courseId === id && (r.status === "APPROVED" || (signedIn() && r.studentId === ME)))
    .sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({ id: r.id, authorName: r.authorName, rating: r.rating, comment: r.comment, createdAt: r.createdAt, status: r.status, mine: r.studentId === ME, featured: r.featured })),
);

function requireSignedIn() {
  if (!signedIn()) fail(401, "UNAUTHORIZED", "courses.errors.signIn");
}

route("POST", "/api/v1/me/lms/courses/{id}/review", ([id], body, _q, data) => {
  requireSignedIn();
  const { rating, comment } = body as { rating: number; comment: string | null };
  if (!myEnrolment(data, id)) refuse("courses.errors.reviewEnrolled");
  if (data.reviews.some((r) => r.courseId === id && r.studentId === ME)) refuse("courses.errors.reviewTwice");
  data.reviews.push({ id: `r-${Date.now()}`, courseId: id, studentId: ME, authorName: "Sample Student", rating, comment: comment?.trim() || null, createdAt: new Date().toISOString(), status: "PENDING", featured: false });
  return null;
});

route("PUT", "/api/v1/me/favourites/courses/{id}", ([id], _b, _q, data) => {
  requireSignedIn();
  if (!data.favourites.includes(id)) data.favourites.push(id);
  return null;
});
route("DELETE", "/api/v1/me/favourites/courses/{id}", ([id], _b, _q, data) => {
  data.favourites = data.favourites.filter((f) => f !== id);
  return null;
});

route("POST", "/api/v1/lms/courses/{id}/enrol", ([id], _b, _q, data) => {
  requireSignedIn();
  const record = liveCourse(data, id);
  if (record.live.price > 0) refuse("courses.errors.notFree");
  if (myEnrolment(data, id)) return null;
  const end = accessEndDay(record.live.access, dhakaToday());
  data.enrolments.push({ id: `enr-free-${Date.now()}`, courseId: id, studentId: ME, source: "ORDER", plan: "FREE", agreedTotal: 0, parts: [], startedAt: new Date().toISOString(), accessEndsAt: end ? endOfDhakaDay(end) : null, revokedAt: null });
  return null;
});

route("GET", "/api/v1/me/lms/courses", (_m, _b, _q, data): LmsMyCourse[] => {
  requireSignedIn();
  return data.enrolments
    .filter((e) => e.studentId === ME && !e.revokedAt)
    .map((enrolment) => {
      const record = course(data, enrolment.courseId);
      const s = standingOf(data, enrolment);
      const views = sectionsView(data, record.live, s).flatMap((sec) => sec.items);
      const progress = data.progress[ME] ?? {};
      const lastOpened = views
        .filter((v) => progress[v.id] && !v.done && v.state === "OPEN")
        .sort((a, b) => (progress[b.id]?.openedAt ?? "").localeCompare(progress[a.id]?.openedAt ?? ""))[0];
      const next = lastOpened ?? views.find((v) => v.state === "OPEN" && !v.done && v.kind !== "EXAM") ?? null;
      const upcoming = views.filter((v) => v.state === "SOON" && v.availableFrom).sort((a, b) => a.availableFrom!.localeCompare(b.availableFrom!))[0];
      return {
        course: card(data, record),
        enrolment: enrolmentView(data, enrolment),
        continueItem: next ? { id: next.id, titleEn: next.titleEn, titleBn: next.titleBn, kind: next.kind } : null,
        nextItem: upcoming ? { id: upcoming.id, titleEn: upcoming.titleEn, titleBn: upcoming.titleBn, at: upcoming.availableFrom!, live: upcoming.live } : null,
      };
    });
});

function itemAccess(data: Db, itemId: string) {
  const found = findItem(data, itemId);
  if (found.record.status === "DRAFT") notFound();
  const enrolment = myEnrolment(data, found.record.id);
  const s = enrolment ? standingOf(data, enrolment) : null;
  const view = itemView(data, found.item, found.sectionId, s);
  return { ...found, enrolment, standing: s, view };
}

route("GET", "/api/v1/me/lms/items/{id}", ([id], _b, _q, data): LmsItemDetail => {
  const { record, item, view, standing: s } = itemAccess(data, id);
  const flat = items(record.live);
  const index = flat.findIndex((i) => i.id === id);
  const open = view.state === "OPEN";
  if (open && signedIn()) {
    data.progress[ME] = data.progress[ME] ?? {};
    const existing = data.progress[ME][id];
    data.progress[ME][id] = existing ? { ...existing, openedAt: new Date().toISOString() } : { seconds: [], done: false, openedAt: new Date().toISOString() };
  }
  return {
    item: view,
    courseId: record.id,
    courseTitleEn: record.live.titleEn,
    courseTitleBn: record.live.titleBn,
    notesEn: open ? item.notesEn : "",
    notesBn: open ? item.notesBn : "",
    attachments: open ? item.attachments.map((a, i) => ({ index: i, name: a.name, byteSize: a.byteSize, downloadable: a.downloadable })) : [],
    sections: sectionsView(data, record.live, s),
    previousId: index > 0 ? flat[index - 1].id : null,
    nextId: index < flat.length - 1 ? flat[index + 1].id : null,
    canAsk: signedIn() && open && item.kind === "CLASS",
  };
});

route("GET", "/api/v1/me/lms/items/{id}/play", ([id], _b, _q, data): LmsPlay => {
  const { item, view } = itemAccess(data, id);
  if (view.state !== "OPEN" || item.kind !== "CLASS" || !item.videoId) fail(403, "ACCESS_DENIED", "courses.errors.locked");
  const record = data.progress[ME]?.[id];
  const resumeAt = record && !record.done ? Math.max(0, ...record.seconds.map(([, b]) => b)) : 0;
  return {
    source: "YOUTUBE",
    token: encodePlayToken(item.videoId),
    resumeAt,
    durationSeconds: item.durationMinutes ? item.durationMinutes * 60 : null,
    watermark: { name: "Sample Student", phone: "01712-345678" },
  };
});

function mergeRanges(ranges: [number, number][]): [number, number][] {
  const sorted = [...ranges].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

route("POST", "/api/v1/me/lms/items/{id}/progress", ([id], body, _q, data) => {
  requireSignedIn();
  const { item, view } = itemAccess(data, id);
  if (view.state !== "OPEN") fail(403, "ACCESS_DENIED", "courses.errors.locked");
  const report = body as LmsProgressReport;
  data.progress[ME] = data.progress[ME] ?? {};
  const record = data.progress[ME][id] ?? { seconds: [], done: false, openedAt: new Date().toISOString() };
  record.seconds = mergeRanges([...record.seconds, ...(report.ranges ?? [])]);
  const length = (item.durationMinutes ?? 0) * 60;
  const covered = record.seconds.reduce((s, [a, b]) => s + (b - a), 0);
  if (report.done !== undefined) record.done = report.done;
  else if (length > 0 && covered / length >= 0.8) record.done = true;
  data.progress[ME][id] = record;
  return watched(data, ME, item);
});

function questionView(q: QuestionRecord, staff: boolean): LmsQuestion {
  return {
    id: q.id,
    itemId: q.itemId,
    authorName: q.authorName,
    body: q.body,
    createdAt: q.createdAt,
    mine: !staff && q.studentId === ME,
    hidden: q.hidden,
    answers: q.answers,
  };
}

function questionsToday(data: Db): number {
  const today = dhakaToday();
  return data.questions.filter((q) => q.studentId === ME && dhakaToday(Date.parse(q.createdAt)) === today).length;
}

route("GET", "/api/v1/me/lms/items/{id}/questions", ([id], _b, _q, data) => {
  const { view } = itemAccess(data, id);
  if (!signedIn() || (view.state !== "OPEN" && view.state !== "OVERDUE")) fail(403, "ACCESS_DENIED", "courses.errors.locked");
  return {
    questions: data.questions
      .filter((q) => q.itemId === id && (!q.hidden || q.studentId === ME))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((q) => questionView(q, false)),
    remainingToday: Math.max(0, 10 - questionsToday(data)),
  };
});

route("POST", "/api/v1/me/lms/items/{id}/questions", ([id], body, _q, data) => {
  requireSignedIn();
  const { record, view } = itemAccess(data, id);
  if (view.state !== "OPEN") refuse("courses.errors.askLocked");
  const text = String((body as { body: string }).body ?? "").trim();
  if (!text) refuse("courses.errors.questionEmpty");
  if (text.length > 1000) refuse("courses.errors.questionLong");
  if (questionsToday(data) >= 10) refuse("courses.errors.questionLimit");
  data.questions.push({ id: `q-${Date.now()}`, courseId: record.id, itemId: id, studentId: ME, authorName: "Sample Student", body: text, createdAt: new Date().toISOString(), hidden: false, answers: [] });
  return null;
});

route("DELETE", "/api/v1/me/lms/questions/{id}", ([id], _b, _q, data) => {
  const question = data.questions.find((q) => q.id === id && q.studentId === ME) ?? notFound();
  if (question.answers.length) refuse("courses.errors.questionAnswered");
  data.questions = data.questions.filter((q) => q.id !== id);
  return null;
});

route("POST", "/api/v1/lms/orders", (_m, body, _q, data): LmsOrderStarted => {
  requireSignedIn();
  const request = body as LmsOrderRequest;
  const record = liveCourse(data, request.courseId);
  if (record.status !== "PUBLISHED") refuse("courses.errors.notOnSale");
  const enrolment = myEnrolment(data, record.id);
  const today = dhakaToday();
  let amount: number;
  if (request.purpose === "FULL" || (request.purpose === "INSTALMENT" && request.optionId)) {
    if (enrolment && standingOf(data, enrolment).status !== "ENDED") refuse("courses.errors.alreadyEnrolled");
    if (record.live.price <= 0) refuse("courses.errors.freeCourse");
    const active = discountActive(record.live.discountPercent, record.live.discountEndsAt);
    if (request.purpose === "FULL") {
      amount = active ? discounted(record.live.price, record.live.discountPercent) : record.live.price;
    } else {
      const option = record.live.paymentOptions.find((o) => o.id === request.optionId) ?? notFound();
      const resolved = resolveOption(option, active ? record.live.discountPercent : null, today);
      if (!resolved.available) refuse("courses.errors.optionGone");
      amount = resolved.parts[0].amount;
    }
  } else {
    if (!enrolment) refuse("courses.errors.notEnrolled");
    const s = standingOf(data, enrolment);
    if (!s.nextDue) refuse("courses.errors.nothingDue");
    amount = request.purpose === "BALANCE" ? s.due : s.nextDue.amount;
  }
  // One open order per student and course: a new one cancels the old (section 7, rule 4).
  data.orders.filter((o) => o.courseId === record.id && o.status === "INITIATED").forEach((o) => (o.status = "CANCELLED"));
  const tranId = `LMS${Date.now().toString().slice(-9)}`;
  const isLater = request.purpose !== "FULL" && !(request.purpose === "INSTALMENT" && request.optionId);
  data.orders.push({
    id: `ord-${tranId}`,
    tranId,
    courseId: record.id,
    enrolmentId: isLater ? enrolment!.id : null,
    purpose: request.purpose,
    optionId: request.optionId ?? null,
    amount,
    status: "INITIATED",
    receiptNo: null,
  });
  return { orderId: `ord-${tranId}`, tranId, amount, redirectUrl: `/courses/${record.id}/checkout/result?tran=${tranId}` };
});

route("GET", "/api/v1/lms/orders/{tran}", ([tran], _b, query, data): LmsOrderResult => {
  // The preview stands in for SSLCommerz: opening the result page pays the order, unless it asks for a failure.
  const order = data.orders.find((o) => o.tranId === tran) ?? notFound();
  if (order.status === "INITIATED") {
    if (query.get("simulate") === "fail") order.status = "FAILED";
    else completeOrder(data, tran);
  }
  const record = course(data, order.courseId);
  return {
    tranId: tran,
    status: order.status,
    amount: order.amount,
    courseId: record.id,
    courseTitleEn: record.live.titleEn,
    courseTitleBn: record.live.titleBn,
    purpose: order.purpose,
    receiptNo: order.receiptNo,
  };
});

route("GET", "/api/v1/me/lms/payments", (_m, _b, _q, data) => {
  requireSignedIn();
  const mine = new Set(data.enrolments.filter((e) => e.studentId === ME).map((e) => e.id));
  return data.payments.filter((p) => mine.has(p.enrolmentId)).sort((a, b) => b.paidOn.localeCompare(a.paidOn)).map((p) => paymentView(data, p));
});

/* staff */

route("GET", "/api/v1/staff/lms/courses", (_m, _b, _q, data): LmsStaffCourseRow[] =>
  data.courses
    .filter((c) => canSeeCourse(data, c))
    .map((c) => {
      const enrolments = data.enrolments.filter((e) => e.courseId === c.id && !e.revokedAt);
      return {
        id: c.id,
        titleEn: c.live.titleEn,
        titleBn: c.live.titleBn,
        status: c.status,
        categoryId: c.live.categoryId,
        price: c.live.price,
        enrolled: enrolments.length,
        income: enrolments.reduce((s, e) => s + paidOn(data, e.id), 0),
        changesWaiting: Boolean(c.staged),
        updatedAt: c.updatedAt,
        instructorUserIds: instructorUsers(data, c.live),
      };
    }),
);

route("POST", "/api/v1/staff/lms/courses", (_m, body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const input = body as { titleEn: string; titleBn: string; categoryId: string | null };
  if (!input.titleEn?.trim() || !input.titleBn?.trim()) refuse("courses.errors.titleRequired");
  const id = `course-${Date.now().toString(36)}`;
  const today = dhakaToday();
  data.courses.push({
    id,
    status: "DRAFT",
    publishedAt: null,
    live: {
      titleEn: input.titleEn.trim(),
      titleBn: input.titleBn.trim(),
      summaryEn: "",
      summaryBn: "",
      descriptionEn: "",
      descriptionBn: "",
      categoryId: input.categoryId,
      coverUrl: null,
      price: 0,
      discountPercent: null,
      discountEndsAt: null,
      popular: false,
      graceDays: 3,
      access: { kind: "FIXED_DATE", endsOn: addDays(today, 180), days: null },
      whatsappUrl: null,
      instructorIds: [],
      paymentOptions: [],
      routinePdf: null,
      sections: [],
    },
    staged: null,
    stagedBy: null,
    stagedAt: null,
    updatedAt: new Date().toISOString(),
    changeLog: [],
  });
  return { id };
});

route("GET", "/api/v1/staff/lms/courses/{id}", ([id], _b, _q, data) => {
  const record = course(data, id);
  if (!canSeeCourse(data, record)) fail(403, "ACCESS_DENIED", "courses.errors.forbidden");
  return staffCourse(data, record);
});

route("PUT", "/api/v1/staff/lms/courses/{id}/draft", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const record = course(data, id);
  const draft = body as LmsCourseDraft;
  validateDraft(draft);
  if (record.status === "DRAFT") {
    record.live = draft;
  } else if (JSON.stringify(draft) === JSON.stringify(record.live)) {
    record.staged = null;
    record.stagedBy = null;
    record.stagedAt = null;
  } else {
    record.staged = draft;
    record.stagedBy = staffName().name;
    record.stagedAt = new Date().toISOString();
  }
  record.updatedAt = new Date().toISOString();
  return staffCourse(data, record);
});

route("POST", "/api/v1/staff/lms/courses/{id}/publish", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = course(data, id);
  if (record.status === "DRAFT") {
    validateDraft(record.live);
    if (!items(record.live).length) refuse("courses.errors.publishEmpty");
    record.status = "PUBLISHED";
    record.publishedAt = new Date().toISOString();
  } else if (record.staged) {
    validateDraft(record.staged);
    record.changeLog.push({ at: new Date().toISOString(), by: "Master Admin", count: changeList(data, record.live, record.staged).length });
    record.live = record.staged;
    record.staged = null;
    record.stagedBy = null;
    record.stagedAt = null;
  } else refuse("courses.errors.nothingToPublish");
  record.updatedAt = new Date().toISOString();
  return staffCourse(data, record);
});

route("POST", "/api/v1/staff/lms/courses/{id}/discard", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const record = course(data, id);
  record.staged = null;
  record.stagedBy = null;
  record.stagedAt = null;
  return staffCourse(data, record);
});

route("POST", "/api/v1/staff/lms/courses/{id}/archive", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = course(data, id);
  if (record.status !== "PUBLISHED") refuse("courses.errors.archivePublished");
  record.status = "ARCHIVED";
  return staffCourse(data, record);
});

route("POST", "/api/v1/staff/lms/courses/{id}/restore", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = course(data, id);
  record.status = "PUBLISHED";
  return staffCourse(data, record);
});

route("DELETE", "/api/v1/staff/lms/courses/{id}", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = course(data, id);
  if (!staffCourse(data, record).deletable) refuse("courses.errors.notDeletable");
  data.courses = data.courses.filter((c) => c.id !== id);
  return null;
});

route("GET", "/api/v1/staff/lms/categories", (_m, _b, _q, data) =>
  data.categories
    .map((c) => ({ ...c, courseCount: data.courses.filter((x) => x.live.categoryId === c.id).length }))
    .sort((a, b) => a.position - b.position),
);
route("POST", "/api/v1/staff/lms/categories", (_m, body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const input = body as { titleEn: string; titleBn: string };
  if (!input.titleEn?.trim() || !input.titleBn?.trim()) refuse("courses.errors.titleRequired");
  data.categories.push({ id: `cat-${Date.now().toString(36)}`, titleEn: input.titleEn.trim(), titleBn: input.titleBn.trim(), position: data.categories.length, courseCount: 0 });
  return null;
});
route("PUT", "/api/v1/staff/lms/categories/{id}", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const category = data.categories.find((c) => c.id === id) ?? notFound();
  const input = body as { titleEn: string; titleBn: string };
  if (!input.titleEn?.trim() || !input.titleBn?.trim()) refuse("courses.errors.titleRequired");
  category.titleEn = input.titleEn.trim();
  category.titleBn = input.titleBn.trim();
  return null;
});
route("POST", "/api/v1/staff/lms/categories/order", (_m, body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const ids = (body as { ids: string[] }).ids;
  ids.forEach((id, index) => {
    const category = data.categories.find((c) => c.id === id);
    if (category) category.position = index;
  });
  return null;
});
route("DELETE", "/api/v1/staff/lms/categories/{id}", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  if (data.courses.some((c) => c.live.categoryId === id || c.staged?.categoryId === id)) refuse("courses.errors.categoryInUse");
  data.categories = data.categories.filter((c) => c.id !== id);
  return null;
});

route("GET", "/api/v1/staff/lms/instructors", (_m, _b, _q, data) => data.instructors);
route("GET", "/api/v1/staff/lms/students/{id}/enrolments", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  return data.enrolments
    .filter((e) => e.studentId === id)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map((e) => {
      const record = data.courses.find((c) => c.id === e.courseId);
      return { ...enrolmentRow(data, e), courseId: e.courseId, courseTitleEn: record?.live.titleEn ?? "", courseTitleBn: record?.live.titleBn ?? "" };
    });
});

// The preview keeps no file: it answers with a made-up stored name. lmsUpload (request.ts) gives an image an address in the browser.
route("POST", "/api/v1/staff/lms/uploads", (_m, body) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const input = body as { name: string; byteSize: number; kind: "PDF" | "IMAGE" };
  const storedName = `preview-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e4)}`;
  return { storedName, name: input.name, byteSize: input.byteSize, url: `/preview/uploads/${storedName}` };
});
route("GET", "/api/v1/staff/lms/instructor-accounts", (_m, _b, _q, data) => data.staffInstructors);
route("POST", "/api/v1/staff/lms/instructors", (_m, body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const input = body as Omit<(typeof data.instructors)[number], "id">;
  if (!input.nameEn?.trim() || !input.nameBn?.trim()) refuse("courses.errors.nameRequired");
  data.instructors.push({ ...input, id: `ins-${Date.now().toString(36)}`, userName: data.staffInstructors.find((s) => s.id === input.userId)?.name ?? null });
  return null;
});
route("PUT", "/api/v1/staff/lms/instructors/{id}", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const index = data.instructors.findIndex((i) => i.id === id);
  if (index < 0) notFound();
  const input = body as Omit<(typeof data.instructors)[number], "id">;
  if (!input.nameEn?.trim() || !input.nameBn?.trim()) refuse("courses.errors.nameRequired");
  data.instructors[index] = { ...input, id, userName: data.staffInstructors.find((s) => s.id === input.userId)?.name ?? null };
  return null;
});

function enrolmentRow(data: Db, enrolment: EnrolmentRecord): LmsStaffEnrolmentRow {
  const s = standingOf(data, enrolment);
  const record = course(data, enrolment.courseId);
  const learnable = items(record.live).filter((i) => i.kind !== "EXAM");
  const done = learnable.filter((i) => watched(data, enrolment.studentId, i).done).length;
  return {
    id: enrolment.id,
    student: studentName(data, enrolment.studentId),
    source: enrolment.source,
    plan: enrolment.plan,
    status: s.status,
    paid: s.paid,
    due: s.due,
    nextDueOn: s.nextDue?.dueOn ?? null,
    progressPercent: learnable.length ? Math.round((done / learnable.length) * 100) : 0,
    startedAt: enrolment.startedAt,
    accessEndsAt: enrolment.accessEndsAt,
  };
}

route("GET", "/api/v1/staff/lms/courses/{id}/enrolments", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  return data.enrolments.filter((e) => e.courseId === id).map((e) => enrolmentRow(data, e));
});

route("GET", "/api/v1/staff/lms/courses/{id}/watch", ([id], _b, _q, data): LmsWatchRow[] => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const record = course(data, id);
  const students = data.enrolments.filter((e) => e.courseId === id && !e.revokedAt).map((e) => e.studentId);
  return items(record.live)
    .filter((i) => i.kind !== "EXAM")
    .map((item) => ({
      itemId: item.id,
      titleEn: item.titleEn,
      titleBn: item.titleBn,
      opened: students.filter((s) => watched(data, s, item).opened).length,
      finished: students.filter((s) => watched(data, s, item).done).length,
    }));
});

function enrolment(data: Db, id: string): EnrolmentRecord {
  return data.enrolments.find((e) => e.id === id) ?? notFound();
}

route("GET", "/api/v1/staff/lms/enrolments/{id}", ([id], _b, _q, data): LmsStaffEnrolment => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const record = enrolment(data, id);
  const c = course(data, record.courseId);
  const s = standingOf(data, record);
  return {
    ...enrolmentRow(data, record),
    courseId: c.id,
    courseTitleEn: c.live.titleEn,
    courseTitleBn: c.live.titleBn,
    agreedTotal: record.agreedTotal,
    instalments: s.instalments,
    payments: data.payments.filter((p) => p.enrolmentId === id).sort((a, b) => b.paidOn.localeCompare(a.paidOn)).map((p) => paymentView(data, p)),
    locksOn: s.locksOn,
    progress: items(c.live)
      .filter((i) => i.kind !== "EXAM")
      .map((i) => {
        const w = watched(data, record.studentId, i);
        return { itemId: i.id, titleEn: i.titleEn, titleBn: i.titleBn, kind: i.kind, watchedPercent: w.percent, done: w.done };
      }),
  };
});

route("POST", "/api/v1/staff/lms/enrolments/{id}/payments", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const record = enrolment(data, id);
  const input = body as LmsRecordPayment;
  const s = standingOf(data, record);
  if (!(input.amount > 0)) refuse("courses.errors.amount");
  if (input.amount > s.due) refuse("courses.errors.amountOverDue");
  if (!input.paidOn || input.paidOn > dhakaToday()) refuse("courses.errors.paidOnFuture");
  const by = staffName();
  addPayment(data, record, input.amount, input.method, input.paidOn, { name: by.name, role: by.role as "MASTER_ADMIN" | "SYSTEM_ADMIN" }, input.reference);
  return null;
});

route("POST", "/api/v1/staff/lms/payments/{id}/void", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN");
  const payment = data.payments.find((p) => p.id === id) ?? notFound();
  const reason = String((body as { reason: string }).reason ?? "").trim();
  if (!reason) refuse("courses.errors.reasonRequired");
  payment.voidedAt = new Date().toISOString();
  payment.voidReason = reason;
  if (payment.reviewStatus === "TO_REVIEW") payment.reviewStatus = "REVIEWED";
  return null;
});

route("POST", "/api/v1/staff/lms/payments/{id}/reviewed", ([id], _b, _q, data) => {
  requireRole("MASTER_ADMIN");
  const payment = data.payments.find((p) => p.id === id) ?? notFound();
  payment.reviewStatus = "REVIEWED";
  return null;
});

route("GET", "/api/v1/staff/lms/payments", (_m, _b, query, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const review = query.get("review");
  return data.payments
    .filter((p) => !review || p.reviewStatus === review)
    .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
    .map((p) => ({ ...paymentView(data, p), student: studentName(data, enrolment(data, p.enrolmentId).studentId) }));
});

route("POST", "/api/v1/staff/lms/enrolments/{id}/extend", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = enrolment(data, id);
  const endsOn = (body as { endsOn: string | null }).endsOn;
  if (endsOn && endsOn < dhakaToday()) refuse("courses.errors.extendPast");
  record.accessEndsAt = endsOn ? endOfDhakaDay(endsOn) : null;
  return null;
});

route("POST", "/api/v1/staff/lms/enrolments/{id}/revoke", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = enrolment(data, id);
  if (!String((body as { reason: string }).reason ?? "").trim()) refuse("courses.errors.reasonRequired");
  record.revokedAt = new Date().toISOString();
  return null;
});

route("POST", "/api/v1/staff/lms/enrolments/{id}/refund", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN");
  const record = enrolment(data, id);
  const { amount, reason } = body as { amount: number; reason: string };
  if (!String(reason ?? "").trim()) refuse("courses.errors.reasonRequired");
  if (!(amount > 0) || amount > paidOn(data, id)) refuse("courses.errors.refundAmount");
  const payment = addPayment(data, record, amount, "BANK", dhakaToday(), { name: "Master Admin", role: "MASTER_ADMIN" }, reason);
  payment.refund = true;
  payment.reviewStatus = "NONE";
  record.revokedAt = new Date().toISOString();
  return null;
});

route("POST", "/api/v1/staff/lms/grants", (_m, body, _q, data) => {
  requireRole("MASTER_ADMIN");
  const request = body as LmsGrantRequest;
  const record = course(data, request.courseId);
  if (record.status === "DRAFT") refuse("courses.errors.grantDraft");
  const studentIds =
    request.target.kind === "STUDENT"
      ? [request.target.studentId]
      : data.batches.find((b) => b.id === (request.target as { batchId: string }).batchId)?.studentIds ?? [];
  const today = dhakaToday();
  const end = accessEndDay(record.live.access, today);
  let created = 0;
  let skipped = 0;
  for (const studentId of studentIds) {
    if (data.enrolments.some((e) => e.courseId === record.id && e.studentId === studentId && !e.revokedAt)) {
      skipped += 1;
      continue;
    }
    const parts =
      request.money.kind === "FREE"
        ? []
        : request.money.parts?.length
          ? request.money.parts.map((p, i) => ({ seq: i + 1, amount: p.amount, dueOn: p.dueOn }))
          : [{ seq: 1, amount: request.money.total, dueOn: today }];
    data.enrolments.push({
      id: `enr-grant-${Date.now().toString(36)}-${created}`,
      courseId: record.id,
      studentId,
      source: request.target.kind === "BATCH" ? "BATCH" : "MANUAL",
      plan: request.money.kind === "FREE" ? "FREE" : request.money.parts?.length ? "CUSTOM" : "FULL",
      agreedTotal: parts.reduce((s, p) => s + p.amount, 0),
      parts,
      startedAt: new Date().toISOString(),
      accessEndsAt: end ? endOfDhakaDay(end) : null,
      revokedAt: null,
    });
    created += 1;
  }
  return { created, skipped };
});

route("GET", "/api/v1/staff/lms/students", (_m, _b, query, data) => {
  const q = (query.get("q") ?? "").toLowerCase().replace(/[-\s]/g, "");
  if (q.length < 2) return [];
  return data.students.filter((s) => s.id !== ME && `${s.name.toLowerCase()}${s.phone.replace(/-/g, "")}`.includes(q));
});

route("GET", "/api/v1/staff/lms/batches", (_m, _b, _q, data) => data.batches.map(({ studentIds: _ids, ...b }) => b));

route("GET", "/api/v1/staff/lms/exam-options", (_m, _b, query, data) => {
  const q = (query.get("q") ?? "").toLowerCase();
  return data.exams.filter((e) => !q || `${e.titleEn} ${e.titleBn}`.toLowerCase().includes(q));
});

route("GET", "/api/v1/staff/lms/courses/{id}/questions", ([id], _b, _q, data): LmsStaffQuestion[] => {
  const record = course(data, id);
  if (!canSeeCourse(data, record)) fail(403, "ACCESS_DENIED", "courses.errors.forbidden");
  const all = items(record.live);
  return data.questions
    .filter((q) => q.courseId === id)
    .sort((a, b) => Number(a.answers.length > 0) - Number(b.answers.length > 0) || b.createdAt.localeCompare(a.createdAt))
    .map((q) => {
      const item = all.find((i) => i.id === q.itemId);
      return { ...questionView(q, true), itemTitleEn: item?.titleEn ?? "", itemTitleBn: item?.titleBn ?? "" };
    });
});

route("POST", "/api/v1/staff/lms/questions/{id}/answers", ([id], body, _q, data) => {
  const question = data.questions.find((q) => q.id === id) ?? notFound();
  if (!canSeeCourse(data, course(data, question.courseId))) fail(403, "ACCESS_DENIED", "courses.errors.forbidden");
  const text = String((body as { body: string }).body ?? "").trim();
  if (!text) refuse("courses.errors.questionEmpty");
  const by = staffName();
  question.answers.push({ id: `a-${Date.now()}`, authorName: by.name, authorRole: by.role, body: text, createdAt: new Date().toISOString() });
  return null;
});

route("POST", "/api/v1/staff/lms/questions/{id}/hide", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const question = data.questions.find((q) => q.id === id) ?? notFound();
  question.hidden = Boolean((body as { hidden: boolean }).hidden);
  return null;
});

route("GET", "/api/v1/staff/lms/courses/{id}/reviews", ([id], _b, _q, data): LmsReview[] => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  return data.reviews
    .filter((r) => r.courseId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({ id: r.id, authorName: r.authorName, rating: r.rating, comment: r.comment, createdAt: r.createdAt, status: r.status, mine: false, featured: r.featured }));
});

route("POST", "/api/v1/staff/lms/reviews/{id}/moderate", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const review = data.reviews.find((r) => r.id === id) ?? notFound();
  const input = body as { status: "APPROVED" | "HIDDEN"; featured?: boolean };
  review.status = input.status;
  review.featured = input.status === "APPROVED" && Boolean(input.featured) && Boolean(review.comment);
  return null;
});

route("GET", "/api/v1/staff/lms/courses/{id}/announcements", ([id], _b, _q, data): LmsAnnouncement[] =>
  data.announcements
    .filter((a) => a.courseId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ courseId: _courseId, ...a }) => a),
);

route("POST", "/api/v1/staff/lms/courses/{id}/announcements", ([id], body, _q, data) => {
  requireRole("MASTER_ADMIN", "SYSTEM_ADMIN");
  const input = body as Omit<LmsAnnouncement, "id" | "createdAt">;
  if (!input.titleEn?.trim() || !input.titleBn?.trim() || !input.bodyEn?.trim() || !input.bodyBn?.trim()) refuse("courses.errors.announcementFields");
  data.announcements.push({ ...input, id: `ann-${Date.now()}`, courseId: id, createdAt: new Date().toISOString() });
  return null;
});

const YOUTUBE_ID = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|live\/|shorts\/))([A-Za-z0-9_-]{11})/;

route("GET", "/api/v1/staff/lms/youtube", (_m, _b, query): LmsYoutubeCheck => {
  const url = query.get("url") ?? "";
  const match = YOUTUBE_ID.exec(url);
  if (!match) return { ok: false, videoId: null, title: null, thumbnailUrl: null, reason: "NOT_A_LINK" };
  // The preview pretends: a link with "private" in it is not found, and one with "noembed" has embedding off.
  if (/private/i.test(url)) return { ok: false, videoId: match[1], title: null, thumbnailUrl: null, reason: "NOT_FOUND" };
  if (/noembed/i.test(url)) return { ok: false, videoId: match[1], title: null, thumbnailUrl: null, reason: "EMBED_OFF" };
  return { ok: true, videoId: match[1], title: "YouTube video (title from YouTube)", thumbnailUrl: `https://i.ytimg.com/vi/${match[1]}/hqdefault.jpg`, reason: null };
});

/* ------------------------------------------------------------------ entry points */

/** Answers a course API call from the sample data, after a short pause like a real request. */
export async function previewRequest<T>(path: string, init: Init = {}): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, 180 + Math.random() * 220));
  const method = (init.method ?? "GET").toUpperCase();
  const url = new URL(path, "http://preview.local");
  const data = db();
  for (const [routeMethod, pattern, handler] of routes) {
    if (routeMethod !== method) continue;
    const match = pattern.exec(url.pathname);
    if (!match) continue;
    const result = handler(match.slice(1).map(decodeURIComponent), init.body, url.searchParams, data);
    save(data);
    // A copy, so the screens never hold the store's own objects.
    return (result === undefined ? null : JSON.parse(JSON.stringify(result))) as T;
  }
  fail(404, "RESOURCE_NOT_FOUND", `No preview route for ${method} ${url.pathname}`);
}

/** The bytes of a course PDF (a material, an attachment or the routine). */
export async function previewBlob(path: string): Promise<Blob> {
  await new Promise((resolve) => setTimeout(resolve, 250));
  const data = db();
  const itemMatch = /\/api\/v1\/me\/lms\/items\/([^/]+)\/file/.exec(path);
  if (itemMatch) {
    const { item, view } = itemAccess(data, itemMatch[1]);
    if (view.state !== "OPEN") fail(403, "ACCESS_DENIED", "courses.errors.locked");
    const index = new URL(path, "http://preview.local").searchParams.get("attachment");
    const name = index !== null ? item.attachments[Number(index)]?.name : item.pdf?.name;
    return samplePdf(name ?? item.titleEn, index !== null ? 1 : 3);
  }
  const routineMatch = /\/api\/v1\/lms\/courses\/([^/]+)\/routine\.pdf/.exec(path);
  if (routineMatch) {
    const record = liveCourse(data, routineMatch[1]);
    return samplePdf(record.live.routinePdf?.name ?? "Routine", 1);
  }
  const receiptMatch = /\/api\/v1\/me\/lms\/payments\/([^/]+)\/receipt\.pdf/.exec(path);
  if (receiptMatch) {
    const payment = data.payments.find((p) => p.id === receiptMatch[1]) ?? notFound();
    return samplePdf(`Receipt ${payment.receiptNo}`, 1);
  }
  notFound();
}
