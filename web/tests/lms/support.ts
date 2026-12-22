/**
 * Fixtures shared by the course screen tests: a course card and detail, a staff course draft, and an enrolment. The people come from
 * `tests/helpers/fixtures.ts`, so every workstream's tests see the same accounts.
 */
import type {
  LmsCourseCard,
  LmsCourseDetail,
  LmsCourseDraft,
  LmsEnrolmentView,
  LmsStaffCourse,
  LmsStaffEnrolment,
} from "@/lib/api/lms/types";

export const emptyDraft: LmsCourseDraft = {
  titleEn: "Course one",
  titleBn: "কোর্স এক",
  summaryEn: "A short summary",
  summaryBn: "একটি ছোট সারাংশ",
  descriptionEn: "",
  descriptionBn: "",
  categoryId: "cat1",
  coverUrl: null,
  price: 3000,
  discountPercent: null,
  discountEndsAt: null,
  discountAmount: null,
  plannedClasses: null,
  plannedExams: null,
  popular: false,
  graceDays: 3,
  access: { kind: "NONE", endsOn: null, days: null },
  whatsappUrl: null,
  instructorIds: [],
  paymentOptions: [],
  routinePdf: null,
  sections: [],
};

export function courseCard(over: Partial<LmsCourseCard> = {}): LmsCourseCard {
  return {
    id: "c1",
    titleEn: "Course one",
    titleBn: "কোর্স এক",
    summaryEn: "A short summary",
    summaryBn: "একটি ছোট সারাংশ",
    coverUrl: null,
    categoryId: "cat1",
    pricing: { price: 3000, discountPercent: null, discountEndsAt: null, effectivePrice: 3000, free: false, moduleOnly: false },
    instalments: true,
    popular: false,
    ratingAverage: null,
    ratingCount: 0,
    classCount: 4,
    examCount: 1,
    materialCount: 2,
    totalMinutes: 120,
    instructors: [],
    favourite: false,
    enrolled: false,
    ...over,
  };
}

/** A course page for a signed-out or signed-in visitor: one instalment option, two parts. */
export function courseDetail(over: Partial<LmsCourseDetail> = {}): LmsCourseDetail {
  return {
    ...courseCard(),
    descriptionEn: "",
    descriptionBn: "",
    instructorsFull: [],
    sections: [],
    routine: [],
    routinePdf: null,
    options: [
      {
        id: "opt-2",
        labelEn: "Two instalments",
        labelBn: "দুই কিস্তি",
        total: 3100,
        listTotal: 3100,
        parts: [
          { seq: 1, amount: 1500, dueOn: "2026-11-25" },
          { seq: 2, amount: 1600, dueOn: "2026-12-25" },
        ],
        available: true,
      },
    ],
    access: { kind: "NONE", endsOn: null, days: null },
    graceDays: 3,
    whatsappUrl: null,
    announcements: [],
    enrolment: null,
    signedIn: true,
    canReview: false,
    ...over,
  };
}

export function staffCourse(over: Partial<LmsStaffCourse> = {}): LmsStaffCourse {
  return {
    id: "c1",
    status: "DRAFT",
    publishedAt: null,
    live: emptyDraft,
    staged: null,
    stagedBy: null,
    stagedAt: null,
    changes: [],
    enrolled: 0,
    deletable: true,
    ...over,
  };
}

export function enrolmentView(over: Partial<LmsEnrolmentView> = {}): LmsEnrolmentView {
  return {
    id: "enr-1",
    courseId: "c1",
    source: "ORDER",
    plan: "INSTALMENT",
    status: "ACTIVE",
    agreedTotal: 3000,
    paid: 1000,
    due: 2000,
    startedAt: "2026-11-01T00:00:00Z",
    accessEndsAt: null,
    instalments: [],
    nextDue: { seq: 2, amount: 1000, dueOn: "2026-12-01" },
    locksOn: null,
    progress: { done: 0, total: 4 },
    ...over,
  };
}

export function staffEnrolment(over: Partial<LmsStaffEnrolment> = {}): LmsStaffEnrolment {
  return {
    id: "enr-1",
    student: { id: "s1", name: "Rahim", phone: "01711000001" },
    source: "ORDER",
    plan: "INSTALMENT",
    status: "ACTIVE",
    paid: 1000,
    due: 2000,
    nextDueOn: "2026-12-01",
    progressPercent: 0,
    startedAt: "2026-11-01T00:00:00Z",
    accessEndsAt: null,
    courseId: "c1",
    courseTitleEn: "Course one",
    courseTitleBn: "কোর্স এক",
    agreedTotal: 3000,
    instalments: [],
    payments: [
      {
        id: "p1",
        enrolmentId: "enr-1",
        courseId: "c1",
        courseTitleEn: "Course one",
        courseTitleBn: "কোর্স এক",
        amount: 1000,
        method: "CASH",
        reference: null,
        paidOn: "2026-11-01",
        receiptNo: "R-0001",
        recordedBy: "System Admin",
        recordedByRole: "SYSTEM_ADMIN",
        reviewStatus: "NONE",
        voidedAt: null,
        voidReason: null,
        refund: false,
      },
    ],
    locksOn: null,
    progress: [],
    ...over,
  };
}
