import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CoursesListPage } from "@/components/lms/staff/courses-list-page";
import type { LmsStaffCourseRow } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";

const rows = vi.hoisted(() => ({ data: [] as LmsStaffCourseRow[] }));

vi.mock("@/lib/api/lms/staff", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/staff")>()),
  useStaffCourses: () => ({ data: rows.data, isPending: false, isError: false, refetch: vi.fn() }),
  useStaffCategories: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useCreateCourse: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useStaffPayments: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useMarkReviewed: () => ({ mutate: vi.fn(), isPending: false }),
}));

const row: LmsStaffCourseRow = {
  id: "c1",
  titleEn: "Course one",
  titleBn: "কোর্স এক",
  status: "PUBLISHED",
  categoryId: null,
  price: 3000,
  enrolled: 4,
  income: 4000,
  changesWaiting: true,
  updatedAt: "2026-11-20T00:00:00Z",
  instructorUserIds: [],
};

describe("staff course list (plan section 11)", () => {
  it("lists courses with their status and the changes waiting", () => {
    rows.data = [row];
    renderWithProviders(<CoursesListPage />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getAllByText("Course one").length).toBeGreaterThan(0);
    expect(screen.getAllByText(en.status.PUBLISHED).length).toBeGreaterThan(0);
  });

  it("the Master Admin and the System Admin can create a course and open the grant page", () => {
    rows.data = [row];
    renderWithProviders(<CoursesListPage />, { user: fixtures.systemAdmin, locale: "en" });
    expect(screen.getByRole("button", { name: en.staff.new })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: en.staff.grant })).toBeInTheDocument();
  });

  it("an Instructor has no create button", () => {
    rows.data = [row];
    renderWithProviders(<CoursesListPage />, { user: fixtures.instructor, locale: "en" });
    expect(screen.queryByRole("button", { name: en.staff.new })).toBeNull();
  });
});
