import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import bnFinance from "@/i18n/messages/bn/finance";
import enFinance from "@/i18n/messages/en/finance";
import bnPaymentRecords from "@/i18n/messages/bn/paymentRecords";
import enPaymentRecords from "@/i18n/messages/en/paymentRecords";
import en from "@/i18n/messages/en/courses";
import { FINANCE_SOURCES } from "@/lib/api/exam/finance";
import { FinanceTheme, SOURCE_COLOR } from "@/components/staff/finance/finance-theme";
import { takenByLabel } from "@/components/lms/shared/taken-by";
import { ItemDialog, newItem } from "@/components/lms/staff/item-dialog";
import { EnrolmentPage } from "@/components/lms/staff/enrolment-page";
import { CoursePaymentsCard } from "@/components/lms/student/course-payments-card";
import { StudentCoursesSection } from "@/components/lms/staff/student-courses-section";
import type { LmsPayment, LmsStaffEnrolment, LmsStudentEnrolment } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";
import { staffEnrolment } from "./support";

// Phase 3 slice W4: course payments' taken-by names, the finance course sources, the exam picker's pause, and the course payment rows.

const examCalls = vi.hoisted(() => [] as string[]);
const data = vi.hoisted(() => ({
  enrolment: null as LmsStaffEnrolment | null,
  payments: [] as LmsPayment[],
  studentRows: [] as LmsStudentEnrolment[],
}));

vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  coursesEnabled: true,
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useMyLmsPayments: () => ({ data: data.payments, isPending: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("@/lib/api/lms/staff", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/staff")>()),
  useStaffEnrolment: () => ({ data: data.enrolment, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useStudentEnrolments: () => ({ data: data.studentRows, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useExamOptions: (q: string) => {
    examCalls.push(q);
    return { data: [], isPending: false, isSuccess: true, isError: false, refetch: vi.fn() };
  },
}));

afterEach(() => {
  vi.useRealTimers();
  examCalls.length = 0;
});

function payment(over: Partial<LmsPayment>): LmsPayment {
  return {
    id: "p-x",
    enrolmentId: "enr-1",
    courseId: "c1",
    courseTitleEn: "Course one",
    courseTitleBn: "কোর্স এক",
    amount: 1000,
    method: "CASH",
    reference: null,
    paidOn: "2026-11-01",
    receiptNo: "R-0001",
    recordedBy: null,
    recordedByRole: null,
    reviewStatus: "NONE",
    voidedAt: null,
    voidReason: null,
    refund: false,
    ...over,
  };
}

describe("taken-by name on course payments (G6)", () => {
  it("names the staff member who took the payment", () => {
    expect(takenByLabel("Nasrin Akter", "Staff")).toBe("Nasrin Akter");
  });

  it("says Staff when the staff member has no name (an empty string)", () => {
    expect(takenByLabel("", "Staff")).toBe("Staff");
    expect(takenByLabel("   ", "Staff")).toBe("Staff");
  });

  it("is null for an online payment, which has no one to name", () => {
    expect(takenByLabel(null, "Staff")).toBeNull();
    expect(takenByLabel(undefined, "Staff")).toBeNull();
  });

  it("shows the name, Staff and Online in the enrolment's payment rows", () => {
    data.enrolment = staffEnrolment({
      payments: [
        payment({ id: "p-named", amount: 1000, recordedBy: "Nasrin Akter", recordedByRole: "SYSTEM_ADMIN" }),
        payment({ id: "p-nameless", amount: 500, recordedBy: "", recordedByRole: "SYSTEM_ADMIN" }),
        payment({ id: "p-online", amount: 300, method: "SSLCOMMERZ", recordedBy: null }),
      ],
    });
    renderWithProviders(<EnrolmentPage courseId="c1" enrolmentId="enr-1" />, { user: fixtures.masterAdmin, locale: "en" });
    const table = screen.getAllByRole("table").find((candidate) => within(candidate).queryByText("Nasrin Akter")) as HTMLElement;
    expect(within(table).getByText("Nasrin Akter")).toBeInTheDocument();
    expect(within(table).getByText("Staff")).toBeInTheDocument();
    expect(within(table).getByText(en.staff.online)).toBeInTheDocument();
  });

  it("shows who took each office payment on the student's Course payments card, and nothing for an online one", () => {
    data.payments = [
      payment({ id: "card-named", recordedBy: "Nasrin Akter", receiptNo: "R-0101" }),
      payment({ id: "card-nameless", recordedBy: "", receiptNo: "R-0102" }),
      payment({ id: "card-online", recordedBy: null, method: "SSLCOMMERZ", receiptNo: "R-0103" }),
    ];
    renderWithProviders(<CoursePaymentsCard />, { user: fixtures.student, locale: "en" });
    expect(screen.getByText("Taken by Nasrin Akter")).toBeInTheDocument();
    expect(screen.getByText("Taken by Staff")).toBeInTheDocument();
    expect(screen.getAllByText(/^Taken by/)).toHaveLength(2);
    data.payments = [];
  });
});

describe("student page: Courses section (G3)", () => {
  it("lists each of the student's enrolments with a link to that enrolment", () => {
    data.studentRows = [staffEnrolment({ id: "enr-7", courseId: "c9", courseTitleEn: "Course nine", courseTitleBn: "কোর্স নয়" }) as LmsStudentEnrolment];
    renderWithProviders(<StudentCoursesSection studentId="s1" />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getByText("Course nine")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: en.staff.studentCoursesOpen })).toHaveAttribute("href", "/staff/courses/c9/students/enr-7");
    data.studentRows = [];
  });
});

describe("the exam picker waits for a pause in typing (Q4)", () => {
  it("asks the server for exams only after 300 ms without a keystroke", () => {
    vi.useFakeTimers();
    renderWithProviders(<ItemDialog initial={newItem("EXAM")} isNew onSave={vi.fn()} onClose={vi.fn()} />, {
      user: fixtures.masterAdmin,
      locale: "en",
    });
    expect(examCalls.at(-1)).toBe("");
    const search = screen.getByPlaceholderText(en.staff.findExamHint);
    fireEvent.change(search, { target: { value: "b" } });
    fireEvent.change(search, { target: { value: "ba" } });
    fireEvent.change(search, { target: { value: "ban" } });
    expect(examCalls).not.toContain("ban");
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(examCalls.at(-1)).toBe("ban");
    expect(examCalls).not.toContain("b");
    expect(examCalls).not.toContain("ba");
  });
});

describe("finance course sources (G2)", () => {
  it("labels every finance source in both languages, the two course lines included", () => {
    for (const source of FINANCE_SOURCES) {
      expect(enFinance.source[source], `en ${source}`).toBeTruthy();
      expect(bnFinance.source[source], `bn ${source}`).toBeTruthy();
    }
    expect(enFinance.source.COURSE_PAYMENTS).toBe("Course payments");
    expect(enFinance.source.COURSE_REFUNDS).toBe("Course refunds");
    expect(FINANCE_SOURCES).not.toContain("COURSES");
  });

  it("gives the refund line its own colour, defined in all three theme blocks", () => {
    const { container } = render(<FinanceTheme />);
    const css = container.querySelector("style")?.textContent ?? "";
    expect(css.match(/--fin-src-10:/g)).toHaveLength(3);
    expect(SOURCE_COLOR.COURSE_PAYMENTS).toBe("var(--fin-src-9)");
    expect(SOURCE_COLOR.COURSE_REFUNDS).toBe("var(--fin-src-10)");
  });
});

describe("course kind on Payment records (G1)", () => {
  it("labels the course kind and its item in both languages", () => {
    expect(enPaymentRecords.kind.COURSE).toBe("Course payment");
    expect(enPaymentRecords.item.COURSE).toBe("Course");
    expect(bnPaymentRecords.kind.COURSE).toBeTruthy();
    expect(bnPaymentRecords.item.COURSE).toBe("কোর্স");
  });
});
