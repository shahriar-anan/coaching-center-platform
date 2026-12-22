/**
 * Online courses: the API contract (docs/courses/course-feature-plan.md, stage U). Every course screen reads these shapes, and the
 * API stages 1 to 6 serve them at the paths the hooks in this folder call. Change a shape here and in the plan together.
 *
 * Money is BDT as a number. Dates are ISO strings: instants in UTC (`...Z`), calendar days as `YYYY-MM-DD` (Dhaka days).
 */
import type { PriceView, Role } from "@/lib/api/exam/types";

export type LmsStaffRole = Exclude<Role, "STUDENT">;

/** A course category (staff and public). A subcategory has the id of its parent (V113); a top-level one has null. */
export interface LmsCategory {
  id: string;
  titleEn: string;
  titleBn: string;
  position: number;
  /** Published courses in it (public), or all courses (staff). */
  courseCount: number;
  /** Staff only: the published courses in it (drives the Published / Draft label). */
  publishedCourseCount?: number;
  parentId: string | null;
  /** Public only: the published courses in it and in every subcategory under it. */
  branchCourseCount?: number;
}

/** A course instructor's display profile (D13). `userId` links a staff Instructor account, who then answers the course's Q&A. */
export interface LmsInstructor {
  id: string;
  nameEn: string;
  nameBn: string;
  bioEn: string;
  bioBn: string;
  photoUrl: string | null;
  userId: string | null;
  /** The linked account's name, for staff screens. */
  userName?: string | null;
}

export type LmsAccessKind = "NONE" | "FIXED_DATE" | "DAYS";

/** How long an enrolment lasts (D9). */
export interface LmsAccessRule {
  kind: LmsAccessKind;
  /** FIXED_DATE: the last day of access (Dhaka). */
  endsOn: string | null;
  /** DAYS: days from enrolment. */
  days: number | null;
}

/** One part of an instalment option: due a number of days after purchase, or on a fixed day (D6). Part 1 is paid at checkout. */
export interface LmsOptionPart {
  seq: number;
  amount: number;
  dueDays: number | null;
  dueDate: string | null;
}

export interface LmsPaymentOption {
  id: string;
  labelEn: string;
  labelBn: string;
  parts: LmsOptionPart[];
}

/**
 * An option as a student would get it today: the discount applied, fixed dates already past folded into the first payment, and every
 * date resolved (plan section 7). `available` is false when every date has passed.
 */
export interface LmsResolvedOption {
  id: string;
  labelEn: string;
  labelBn: string;
  total: number;
  listTotal: number;
  parts: { seq: number; amount: number; dueOn: string }[];
  available: boolean;
}

export type LmsItemKind = "CLASS" | "EXAM" | "MATERIAL";

/** The exam an exam item points at. The exam keeps its own rules (D4). */
export interface LmsExamRef {
  /** An exam id, or a package id when `scope` is PACKAGE. */
  id: string;
  scope: "EXAM" | "PACKAGE";
  titleEn: string;
  titleBn: string;
  type: "MCQ" | "WRITTEN" | null;
  /** A live exam's window; null for a practice exam or a package. */
  liveAt: string | null;
  endAt: string | null;
  /** For a package: how many exams it holds. */
  examCount?: number;
}

export interface LmsPdfRef {
  name: string;
  byteSize: number;
  /** Students get a Download button only when this is on (plan, question 8). */
  downloadable: boolean;
  /** Staff only: the stored upload. Students read the file through the item's own file path. */
  storedName?: string;
}

/** A section item as staff edit it (it is part of the course draft). */
export interface LmsItemDraft {
  id: string;
  kind: LmsItemKind;
  titleEn: string;
  titleBn: string;
  free: boolean;
  /** Opens at this instant after publish (D11). Null opens at once. */
  availableFrom: string | null;
  // CLASS
  videoSource: "YOUTUBE" | "BUNNY" | null;
  /** Staff only: the YouTube video id. Never sent to students outside the play endpoint (section 8). */
  videoId: string | null;
  /** Shown to staff and students: served by the API from a stored copy, so it never names the video (stage 2). */
  thumbnailUrl: string | null;
  durationMinutes: number | null;
  live: boolean;
  notesEn: string;
  notesBn: string;
  // EXAM
  exam: LmsExamRef | null;
  // MATERIAL (a class may also carry PDFs: `attachments`)
  pdf: LmsPdfRef | null;
  attachments: LmsPdfRef[];
}

export interface LmsSectionDraft {
  id: string;
  titleEn: string;
  titleBn: string;
  items: LmsItemDraft[];
}

/** The whole editable course: the live version, or the staged revision waiting for the Master Admin (D10). */
export interface LmsCourseDraft {
  titleEn: string;
  titleBn: string;
  summaryEn: string;
  summaryBn: string;
  descriptionEn: string;
  descriptionBn: string;
  categoryId: string | null;
  coverUrl: string | null;
  price: number;
  discountPercent: number | null;
  discountEndsAt: string | null;
  discountAmount: number | null;
  plannedClasses: number | null;
  plannedExams: number | null;
  popular: boolean;
  graceDays: number;
  access: LmsAccessRule;
  whatsappUrl: string | null;
  instructorIds: string[];
  paymentOptions: LmsPaymentOption[];
  routinePdf: LmsPdfRef | null;
  sections: LmsSectionDraft[];
}

export type LmsCourseStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

/* ------------------------------------------------------------------ Student and public */

/**
 * What a student may do with an item now (plan section 6):
 * OPEN, SOON (opens at `availableFrom`), SIGN_IN (free, needs an account), BUY (paid, not enrolled),
 * OVERDUE (locked by an unpaid instalment), ENDED (access over).
 */
export type LmsItemState = "OPEN" | "SOON" | "SIGN_IN" | "BUY" | "OVERDUE" | "ENDED";

export interface LmsItemView {
  id: string;
  sectionId: string;
  kind: LmsItemKind;
  titleEn: string;
  titleBn: string;
  free: boolean;
  availableFrom: string | null;
  durationMinutes: number | null;
  live: boolean;
  thumbnailUrl: string | null;
  exam: LmsExamRef | null;
  /** The PDF's name and size; the file is read through `/api/v1/me/lms/items/{id}/file`. */
  pdf: Omit<LmsPdfRef, "storedName"> | null;
  state: LmsItemState;
  /** Signed-in students: done (D15) and percent watched. */
  done: boolean;
  watchedPercent: number;
}

export interface LmsSectionView {
  id: string;
  titleEn: string;
  titleBn: string;
  items: LmsItemView[];
}

export interface LmsRoutineRow {
  itemId: string;
  kind: LmsItemKind;
  titleEn: string;
  titleBn: string;
  at: string;
  live: boolean;
}

export interface LmsInstructorCard {
  id: string;
  nameEn: string;
  nameBn: string;
  photoUrl: string | null;
}

/** A course in a list. */
export interface LmsCourseCard {
  id: string;
  titleEn: string;
  titleBn: string;
  summaryEn: string;
  summaryBn: string;
  coverUrl: string | null;
  categoryId: string | null;
  pricing: PriceView;
  /** True when the course offers instalments. */
  instalments: boolean;
  popular: boolean;
  ratingAverage: number | null;
  ratingCount: number;
  classCount: number;
  examCount: number;
  /** The numbers the admin typed for the course (null on older courses). */
  plannedClasses?: number | null;
  plannedExams?: number | null;
  materialCount: number;
  /** Total minutes of class video. */
  totalMinutes: number;
  instructors: LmsInstructorCard[];
  favourite: boolean;
  enrolled: boolean;
}

export type LmsInstalmentState = "PAID" | "PART_PAID" | "DUE_SOON" | "DUE" | "OVERDUE" | "UPCOMING";

export interface LmsInstalmentView {
  seq: number;
  amount: number;
  dueOn: string;
  paid: number;
  state: LmsInstalmentState;
}

/**
 * An enrolment's standing (D7, D9). COMPLETED: everything paid. ACTIVE: on instalments, nothing due within 3 days. DUE_SOON,
 * OVERDUE (past the due day, inside the grace days, still open), LOCKED (past the grace days), ENDED (access over),
 * REVOKED (refunded or taken back by the Master Admin).
 */
export type LmsEnrolmentStatus = "COMPLETED" | "ACTIVE" | "DUE_SOON" | "OVERDUE" | "LOCKED" | "ENDED" | "REVOKED";

export type LmsEnrolmentPlan = "FULL" | "INSTALMENT" | "CUSTOM" | "FREE";

export type LmsEnrolmentSource = "ORDER" | "MANUAL" | "BATCH" | "PACKAGE";

export interface LmsEnrolmentView {
  id: string;
  courseId: string;
  source: LmsEnrolmentSource;
  plan: LmsEnrolmentPlan;
  status: LmsEnrolmentStatus;
  agreedTotal: number;
  paid: number;
  due: number;
  startedAt: string;
  /** Null when access has no end. */
  accessEndsAt: string | null;
  instalments: LmsInstalmentView[];
  /** The oldest part not fully paid. */
  nextDue: { seq: number; amount: number; dueOn: string } | null;
  /** The day access locks if the next part stays unpaid: the due day plus the grace days. */
  locksOn: string | null;
  progress: { done: number; total: number };
}

export interface LmsAnnouncement {
  id: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  createdAt: string;
}

/** `GET /api/v1/lms/courses/{id}`: a course page. Signed in, it carries the student's own state. */
export interface LmsCourseDetail extends LmsCourseCard {
  descriptionEn: string;
  descriptionBn: string;
  instructorsFull: LmsInstructor[];
  sections: LmsSectionView[];
  routine: LmsRoutineRow[];
  routinePdf: { name: string; byteSize: number } | null;
  options: LmsResolvedOption[];
  access: LmsAccessRule;
  graceDays: number;
  /** Enrolled students only. */
  whatsappUrl: string | null;
  /** Enrolled students only. */
  announcements: LmsAnnouncement[];
  enrolment: LmsEnrolmentView | null;
  signedIn: boolean;
  /** Can write a review: enrolled (D18), and has not written one. */
  canReview: boolean;
}

/** `GET /api/v1/me/lms/courses`: My courses. */
export interface LmsMyCourse {
  course: LmsCourseCard;
  enrolment: LmsEnrolmentView;
  /** The item to continue with: the last opened that is not done, else the first open one not done. */
  continueItem: { id: string; titleEn: string; titleBn: string; kind: LmsItemKind } | null;
  /** The next dated item still to open. */
  nextItem: { id: string; titleEn: string; titleBn: string; at: string; live: boolean } | null;
  /** The course package this enrolment came from (V115), or null. */
  fromPackage?: { id: string; titleEn: string; titleBn: string } | null;
}

/** `GET /api/v1/me/lms/items/{id}`: the learn page of one item. */
export interface LmsItemDetail {
  item: LmsItemView;
  courseId: string;
  courseTitleEn: string;
  courseTitleBn: string;
  notesEn: string;
  notesBn: string;
  attachments: { index: number; name: string; byteSize: number; downloadable: boolean }[];
  sections: LmsSectionView[];
  previousId: string | null;
  nextId: string | null;
  /** May ask in Q&A: signed in, item open, not locked (plan section 10). */
  canAsk: boolean;
}

/**
 * `GET /api/v1/me/lms/items/{id}/play`. `token` is the video id, scrambled (not encrypted, section 8): `decodePlayToken` reads it.
 * The watermark line is drawn by the player outside the picture (D14).
 */
export interface LmsPlay {
  source: "YOUTUBE" | "BUNNY";
  token: string;
  /** Where the student left off, in seconds. */
  resumeAt: number;
  durationSeconds: number | null;
  watermark: { name: string; phone: string };
}

/** `POST /api/v1/me/lms/items/{id}/progress`: the stretches watched since the last report, in whole seconds, or a manual mark. */
export interface LmsProgressReport {
  ranges?: [number, number][];
  done?: boolean;
}

export interface LmsProgressResult {
  watchedPercent: number;
  done: boolean;
}

export interface LmsAnswer {
  id: string;
  authorName: string;
  authorRole: "MASTER_ADMIN" | "SYSTEM_ADMIN" | "INSTRUCTOR";
  body: string;
  createdAt: string;
}

export interface LmsQuestion {
  id: string;
  itemId: string;
  authorName: string;
  body: string;
  createdAt: string;
  mine: boolean;
  hidden: boolean;
  answers: LmsAnswer[];
}

export interface LmsQuestionList {
  questions: LmsQuestion[];
  /** Questions the student may still ask today (10 a day). */
  remainingToday: number;
}

export interface LmsReview {
  id: string;
  authorName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  status: "PENDING" | "APPROVED" | "HIDDEN";
  mine: boolean;
  featured: boolean;
}

export type LmsOrderPurpose = "FULL" | "INSTALMENT" | "BALANCE";

/** `POST /api/v1/lms/orders`. */
export interface LmsOrderRequest {
  courseId: string;
  purpose: LmsOrderPurpose;
  /** INSTALMENT at checkout: the option picked. Paying a later part needs none. */
  optionId?: string | null;
  /** The mobile number typed at checkout when the account has none (4 Dec). Sent only then. */
  phone?: string;
}

/** The order made; the browser goes to `redirectUrl` (the SSLCommerz gateway page). */
export interface LmsOrderStarted {
  orderId: string;
  tranId: string;
  amount: number;
  redirectUrl: string;
}

export interface LmsOrderResult {
  tranId: string;
  status: "SUCCEEDED" | "FAILED" | "CANCELLED" | "INITIATED";
  amount: number;
  courseId: string;
  courseTitleEn: string;
  courseTitleBn: string;
  purpose: LmsOrderPurpose;
  receiptNo: string | null;
}

export type LmsPayMethod = "SSLCOMMERZ" | "CASH" | "BKASH" | "NAGAD" | "ROCKET" | "BANK";

export interface LmsPayment {
  id: string;
  enrolmentId: string;
  courseId: string;
  courseTitleEn: string;
  courseTitleBn: string;
  amount: number;
  method: LmsPayMethod;
  reference: string | null;
  paidOn: string;
  receiptNo: string;
  recordedBy: string | null;
  recordedByRole: LmsStaffRole | null;
  /** A System Admin's office payment waits for the Master Admin to look at it (D7); it unlocks at once regardless. */
  reviewStatus: "NONE" | "TO_REVIEW" | "REVIEWED";
  voidedAt: string | null;
  voidReason: string | null;
  refund: boolean;
}

/* ------------------------------------------------------------------ Staff */

export interface LmsStaffCourseRow {
  id: string;
  titleEn: string;
  titleBn: string;
  status: LmsCourseStatus;
  categoryId: string | null;
  price: number;
  enrolled: number;
  income: number;
  changesWaiting: boolean;
  updatedAt: string;
  /** Instructors linked to it (an Instructor sees only these courses). */
  instructorUserIds: string[];
}

/** One line of the change list the Master Admin reads before publishing (D10). `key` is under `courses.changes`. */
export interface LmsChange {
  key: string;
  params?: Record<string, string>;
  before?: string | null;
  after?: string | null;
}

/** `GET /api/v1/staff/lms/courses/{id}`. */
export interface LmsStaffCourse {
  id: string;
  status: LmsCourseStatus;
  publishedAt: string | null;
  live: LmsCourseDraft;
  /** The staged revision, when a published course has saved changes waiting. */
  staged: LmsCourseDraft | null;
  stagedBy: string | null;
  stagedAt: string | null;
  changes: LmsChange[];
  enrolled: number;
  /** Students with progress or grants: deleting is refused, archiving keeps them (plan section 9). */
  deletable: boolean;
}

export interface LmsCreateCourse {
  titleEn: string;
  titleBn: string;
  categoryId: string | null;
}

export interface LmsStaffEnrolmentRow {
  id: string;
  student: { id: string; name: string; phone: string };
  source: LmsEnrolmentSource;
  plan: LmsEnrolmentPlan;
  status: LmsEnrolmentStatus;
  paid: number;
  due: number;
  nextDueOn: string | null;
  progressPercent: number;
  startedAt: string;
  accessEndsAt: string | null;
}

/** A row of a student's own enrolments (`GET /api/v1/staff/lms/students/{id}/enrolments`, a route this build adds to contracts.md section 3). */
export interface LmsStudentEnrolment extends LmsStaffEnrolmentRow {
  courseId: string;
  courseTitleEn: string;
  courseTitleBn: string;
}

export interface LmsStaffEnrolment extends LmsStaffEnrolmentRow {
  courseId: string;
  courseTitleEn: string;
  courseTitleBn: string;
  agreedTotal: number;
  instalments: LmsInstalmentView[];
  payments: LmsPayment[];
  locksOn: string | null;
  progress: { itemId: string; titleEn: string; titleBn: string; kind: LmsItemKind; watchedPercent: number; done: boolean }[];
}

export interface LmsWatchRow {
  itemId: string;
  titleEn: string;
  titleBn: string;
  opened: number;
  finished: number;
}

export interface LmsRecordPayment {
  amount: number;
  method: Exclude<LmsPayMethod, "SSLCOMMERZ">;
  reference: string | null;
  paidOn: string;
  note: string | null;
}

export interface LmsGrantRequest {
  courseId: string;
  target: { kind: "STUDENT"; studentId: string } | { kind: "BATCH"; batchId: string };
  /** FREE: no money. PRICE: an agreed total paid at once (FULL) or by `parts` (CUSTOM). */
  money:
    | { kind: "FREE" }
    | { kind: "PRICE"; total: number; parts: { amount: number; dueOn: string }[] | null };
}

export interface LmsGrantResult {
  created: number;
  skipped: number;
}

export interface LmsStaffQuestion extends LmsQuestion {
  itemTitleEn: string;
  itemTitleBn: string;
}

/** A student found by name or phone, for a grant. */
export interface LmsStudentHit {
  id: string;
  name: string;
  phone: string;
}

export interface LmsBatchHit {
  id: string;
  nameEn: string;
  nameBn: string;
  students: number;
}

export interface LmsStaffInstructorAccount {
  id: string;
  name: string;
}

/** `GET /api/v1/staff/lms/youtube?url=`: the link check on save (section 8). */
export interface LmsYoutubeCheck {
  ok: boolean;
  videoId: string | null;
  title: string | null;
  thumbnailUrl: string | null;
  /** NOT_A_LINK, NOT_FOUND (deleted or private), EMBED_OFF. */
  reason: "NOT_A_LINK" | "NOT_FOUND" | "EMBED_OFF" | null;
}

export type { PriceView };

/* ------------------------------------------------------------------ course packages (docs/courses/course-packages-plan.md) */

/** A course package on the website: two or more published courses at one price. */
export interface LmsPackage {
  id: string;
  categoryId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  coverUrl: string | null;
  pricing: PriceView;
  /** The courses' own prices added up: what they cost bought one by one. */
  worth: number;
  popular: boolean;
  courses: LmsCourseCard[];
  /** The courses of it the signed-in student already holds; buying is refused while there is one. */
  heldCourseIds: string[];
  signedIn: boolean;
}

export interface LmsPackageOrderLine {
  courseId: string;
  titleEn: string;
  titleBn: string;
  amount: number;
  receiptNo: string;
}

export interface LmsPackageOrderResult {
  tranId: string;
  status: "SUCCEEDED" | "FAILED" | "CANCELLED" | "INITIATED";
  amount: number;
  packageId: string;
  titleEn: string;
  titleBn: string;
  courses: LmsPackageOrderLine[];
}

/** A course of a package on the staff screens, or one the editor may add. */
export interface LmsStaffPackageCourse {
  id: string;
  titleEn: string;
  titleBn: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  price: number;
  categoryId: string | null;
}

export interface LmsStaffPackage {
  id: string;
  categoryId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  coverUrl: string | null;
  price: number;
  discountPercent: number | null;
  discountEndsAt: string | null;
  popular: boolean;
  status: "DRAFT" | "PUBLISHED";
  position: number;
  courses: LmsStaffPackageCourse[];
  worth: number;
  soldCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LmsPackageInput {
  categoryId: string | null;
  titleEn: string;
  titleBn: string;
  descriptionEn: string;
  descriptionBn: string;
  coverUrl: string | null;
  price: number;
  discountPercent: number | null;
  discountEndsAt: string | null;
  popular: boolean;
  courseIds: string[];
}
