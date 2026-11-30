import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { EnrolmentPanel } from "@/components/lms/student/enrolment-panel";
import type { LmsEnrolmentStatus, LmsEnrolmentView } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";

const start = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useStartOrder: () => start,
}));

/** An instalment enrolment: part 1 paid, part 2 due next, part 3 later. */
function enrolment(status: LmsEnrolmentStatus, over: Partial<LmsEnrolmentView> = {}): LmsEnrolmentView {
  return {
    id: "enr-1",
    courseId: "c1",
    source: "ORDER",
    plan: "INSTALMENT",
    status,
    agreedTotal: 3000,
    paid: 1000,
    due: 2000,
    startedAt: "2026-11-01T00:00:00Z",
    accessEndsAt: null,
    instalments: [
      { seq: 1, amount: 1000, dueOn: "2026-11-01", paid: 1000, state: "PAID" },
      { seq: 2, amount: 1000, dueOn: "2026-12-01", paid: 0, state: "DUE_SOON" },
      { seq: 3, amount: 1000, dueOn: "2027-01-01", paid: 0, state: "UPCOMING" },
    ],
    nextDue: { seq: 2, amount: 1000, dueOn: "2026-12-01" },
    locksOn: "2026-12-05",
    progress: { done: 0, total: 4 },
    ...over,
  };
}

/** The English text of a template with its `{name}` parts cut off, to match a button or alert by its start. */
function startOf(template: string): RegExp {
  return new RegExp(`^${template.split(/\{\w+\}/)[0].trim().replace(/[()]/g, "\\$&")}`);
}

describe("enrolment money panel (D7, plan section 7)", () => {
  beforeEach(() => {
    start.mutate.mockReset();
  });

  it("offers the next instalment and the balance when more than one part is left", () => {
    renderWithProviders(<EnrolmentPanel courseId="c1" enrolment={enrolment("ACTIVE")} />, { user: fixtures.student, locale: "en" });
    fireEvent.click(screen.getByRole("button", { name: startOf(en.enrolment.payNext) }));
    expect(start.mutate).toHaveBeenLastCalledWith(
      { courseId: "c1", purpose: "INSTALMENT", optionId: null },
      expect.any(Object),
    );
    fireEvent.click(screen.getByRole("button", { name: startOf(en.enrolment.payAll) }));
    expect(start.mutate).toHaveBeenLastCalledWith(
      { courseId: "c1", purpose: "BALANCE", optionId: null },
      expect.any(Object),
    );
  });

  it("hides the balance when the next part is all that is left", () => {
    renderWithProviders(
      <EnrolmentPanel courseId="c1" enrolment={enrolment("DUE_SOON", { due: 1000 })} />,
      { user: fixtures.student, locale: "en" },
    );
    expect(screen.getByRole("button", { name: startOf(en.enrolment.payNext) })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: startOf(en.enrolment.payAll) })).toBeNull();
  });

  it("says in red that the course is locked, and offers the payment", () => {
    renderWithProviders(<EnrolmentPanel courseId="c1" enrolment={enrolment("LOCKED")} />, { user: fixtures.student, locale: "en" });
    expect(screen.getByRole("alert")).toHaveTextContent(en.enrolment.lockedAlert.split("{")[0].trim());
    expect(screen.getByRole("button", { name: startOf(en.enrolment.payNext) })).toBeInTheDocument();
  });

  it("warns with the lock day inside the grace days", () => {
    renderWithProviders(<EnrolmentPanel courseId="c1" enrolment={enrolment("OVERDUE")} />, { user: fixtures.student, locale: "en" });
    expect(screen.getByRole("alert")).toHaveTextContent("past its due day");
  });

  it("offers no payment once everything is paid, or after a refund", () => {
    const { unmount } = renderWithProviders(
      <EnrolmentPanel courseId="c1" enrolment={enrolment("COMPLETED", { nextDue: null, due: 0 })} />,
      { user: fixtures.student, locale: "en" },
    );
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    renderWithProviders(<EnrolmentPanel courseId="c1" enrolment={enrolment("REVOKED")} />, { user: fixtures.student, locale: "en" });
    expect(screen.queryByRole("button")).toBeNull();
  });
});
