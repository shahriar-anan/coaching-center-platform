import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import NoticesPage from "@/app/(site)/notices/page";
import bn from "@/i18n/messages/bn/notices";
import { NOTICE_KINDS } from "@/app/(site)/notices/_components/notice-kind";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const base = { createdAt: "2026-11-01T04:00:00Z", readAt: null, score: null, maximum: null, passed: null };

const exam = { id: "e1", moduleId: "m1", examType: "MCQ", titleEn: "Exam one", titleBn: "পরীক্ষা এক", liveAt: null, endAt: null };

/** A money notice's block: the plan's title and the figures the notice carries. */
const installment = {
  titleEn: "Package one",
  titleBn: "কিস্তির প্যাকেজ",
  amount: 2100,
  dueOn: "2026-12-08",
  paid: 2100,
  due: 4200,
  receiptNo: "RCPT-2026-000140",
};

const course = { id: "c1", titleEn: "Course one", titleBn: "কোর্স এক", itemId: null };

/** One row per kind: the exam (or none) the API sends with it, and the link the row should have. */
const rows: Record<(typeof NOTICE_KINDS)[number], { notice: Record<string, unknown>; href: string | null }> = {
  EXAM_REMINDER: { notice: { exam }, href: "/exam/e1" },
  EXAM_STARTING_SOON: { notice: { exam }, href: "/exam/e1" },
  EXAM_OPEN: { notice: { exam }, href: "/exam/e1" },
  PURCHASE_GRANTED: { notice: { exam }, href: "/exam/e1" },
  EXAM_PUBLISHED: { notice: { exam }, href: "/exam/e1" },
  EXAM_TIME_CHANGED: { notice: { exam }, href: "/exam/e1" },
  ACCESS_GRANTED: { notice: { exam }, href: "/exam/e1" },
  RETAKE_AVAILABLE: { notice: { exam }, href: "/exam/e1" },
  // The request notices open the result page, where the request panel shows its status.
  RETAKE_REQUESTED: { notice: { exam }, href: "/exam/e1/result" },
  RETAKE_DECLINED: { notice: { exam }, href: "/exam/e1/result" },
  ANNOUNCEMENT: {
    notice: {
      exam: null,
      announcement: { id: "a1", titleEn: "Closed", titleBn: "বন্ধ", bodyEn: null, bodyBn: null, audience: "ALL", moduleId: null },
    },
    href: null,
  },
  MCQ_SCORE: { notice: { exam, score: 7, maximum: 10, passed: true }, href: "/exam/e1/result" },
  WRITTEN_RESULT: { notice: { exam, score: 30, maximum: 50, passed: false }, href: "/exam/e1/result" },
  // A money notice opens the payments even when the API also sends an exam (plan section 7).
  INSTALLMENT_PAYMENT_RECEIVED: { notice: { exam, installment }, href: "/my-modules?tab=offline" },
  INSTALLMENT_DUE_SOON: { notice: { exam: null, installment }, href: "/my-modules?tab=offline" },
  INSTALLMENT_OVERDUE: { notice: { exam: null, installment }, href: "/my-modules?tab=offline" },
  INSTALLMENT_PAYMENT_VOIDED: { notice: { exam: null, installment }, href: "/my-modules?tab=offline" },
  INSTALLMENT_SCHEDULE_CHANGED: { notice: { exam: null, installment: { paid: 2100, due: 4200 } }, href: "/my-modules?tab=offline" },
  ADMISSION_APPROVED: { notice: { exam: null }, href: "/offline-activities" },
  ADMISSION_CHANGES_REQUESTED: { notice: { exam: null }, href: "/offline-activities" },
  ADMISSION_UPDATED: { notice: { exam: null }, href: "/offline-activities" },
  ADMISSION_CLOSED: { notice: { exam: null }, href: "/offline-activities" },
  ADMISSION_JOIN_CODE: { notice: { exam: null }, href: "/admission/join" },
  ADMISSION_BATCH_ADDED: { notice: { exam: null }, href: "/offline-activities" },
  BATCH_ROUTINE_UPDATED: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_FEE_RECEIVED: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_FEE_VOIDED: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_FEE_DUE_SOON: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_FEE_DUE_TODAY: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_FEE_OVERDUE: { notice: { exam: null }, href: "/offline-activities" },
  OFFLINE_RESULT_PUBLISHED: { notice: { exam: null }, href: "/offline-activities#results" },
  // Course notices (contracts section 7): the money and access kinds open My courses, the rest open the course.
  COURSE_ENROLLED: { notice: { exam: null, course }, href: "/my-courses" },
  COURSE_PAYMENT_RECEIVED: { notice: { exam: null, course, installment }, href: "/my-courses" },
  COURSE_INSTALMENT_DUE_SOON: { notice: { exam: null, course, installment }, href: "/my-courses" },
  COURSE_INSTALMENT_DUE_TODAY: { notice: { exam: null, course, installment }, href: "/my-courses" },
  COURSE_INSTALMENT_OVERDUE: { notice: { exam: null, course, installment }, href: "/my-courses" },
  COURSE_LOCKED: { notice: { exam: null, course }, href: "/my-courses" },
  COURSE_UNLOCKED: { notice: { exam: null, course }, href: "/my-courses" },
  COURSE_ACCESS_ENDING: { notice: { exam: null, course }, href: "/my-courses" },
  COURSE_NEW_ITEM: { notice: { exam: null, course: { ...course, itemId: "i1" } }, href: "/courses/c1/learn/i1" },
  COURSE_QA_ANSWERED: { notice: { exam: null, course: { ...course, itemId: "i1" } }, href: "/courses/c1/learn/i1" },
  COURSE_ANNOUNCEMENT: { notice: { exam: null, course }, href: "/courses/c1" },
  OFFLINE_RESULT_UPDATED: { notice: { exam: null }, href: "/offline-activities#results" },
  BOOK_ORDER_CONFIRMED: { notice: { exam: null, shop: { orderId: "o1", orderNo: "BK-000001", bookId: null, bookTitle: null } }, href: "/books/orders/o1" },
  BOOK_ORDER_SHIPPED: { notice: { exam: null, shop: { orderId: "o1", orderNo: "BK-000001", bookId: null, bookTitle: null } }, href: "/books/orders/o1" },
  BOOK_ORDER_READY: { notice: { exam: null, shop: { orderId: "o1", orderNo: "BK-000001", bookId: null, bookTitle: null } }, href: "/books/orders/o1" },
  BOOK_ORDER_DELIVERED: { notice: { exam: null, shop: { orderId: "o1", orderNo: "BK-000001", bookId: null, bookTitle: null } }, href: "/books/orders/o1" },
  BOOK_ORDER_CANCELLED: { notice: { exam: null, shop: { orderId: "o1", orderNo: "BK-000001", bookId: null, bookTitle: null } }, href: "/books/orders/o1" },
  BOOK_BACK_IN_STOCK: { notice: { exam: null, shop: { orderId: null, orderNo: null, bookId: "b1", bookTitle: "Book one" } }, href: "/books/b1" },
};

function renderOne(kind: string, extra: Record<string, unknown>) {
  mockApi({
    "GET /api/v1/me/notices": {
      content: [{ ...base, id: "n1", kind, ...extra }],
      page: 0,
      totalPages: 1,
    },
  });
  return renderWithProviders(<NoticesPage />, { user: fixtures.student, locale: "bn" });
}

describe("each notice kind: its label and where its row opens (S-002, S-004, S-017)", () => {
  it("has a row case for every kind the API sends", () => {
    expect(Object.keys(rows).sort()).toEqual([...NOTICE_KINDS].sort());
  });

  it.each(NOTICE_KINDS)("%s shows its Bangla label and links where it should", async (kind) => {
    const { notice, href } = rows[kind];
    renderOne(kind, notice);

    // A score row puts "· 7/10" after the label in the same line, so match the label as a part.
    expect(await screen.findByText(bn.kind[kind], { exact: false })).toBeInTheDocument();
    const links = screen.queryAllByRole("link");
    if (href === null) {
      expect(links).toHaveLength(0);
    } else if (kind === "PURCHASE_GRANTED") {
      // A purchase row also has "View payment" (Phase 4, A8), after the row's own link.
      expect(links).toHaveLength(2);
      expect(links[0]).toHaveAttribute("href", href);
      expect(links[1]).toHaveAttribute("href", `/account/payments?examId=${exam.id}`);
    } else {
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAttribute("href", href);
    }
  });

  it("ADMISSION_JOIN_CODE shows the code and opens the join form with it filled in (V101)", async () => {
    renderOne("ADMISSION_JOIN_CODE", { exam: null, code: "AB23CD45" });

    expect(await screen.findByText("AB23CD45")).toBeInTheDocument();
    expect(screen.getByText("আপনার যোগদানের কোড:", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/admission/join#code=AB23CD45");
  });

  it("PURCHASE_GRANTED with no exam named opens my modules", async () => {
    renderOne("PURCHASE_GRANTED", { exam: null });

    // With no exam the label is the row title, and also the kind line under it.
    expect((await screen.findAllByText(bn.kind.PURCHASE_GRANTED)).length).toBeGreaterThan(0);
    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/my-modules");
    expect(links[1]).toHaveAttribute("href", "/account/payments");
  });

  it("an unknown kind shows the generic label and has no link", async () => {
    renderOne("SOMETHING_NEW", { exam: null });

    expect(await screen.findByText(bn.kind.other)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
