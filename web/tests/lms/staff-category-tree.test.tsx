import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CategoriesPage } from "@/components/lms/staff/catalogue-admin-pages";
import { CoursesListPage } from "@/components/lms/staff/courses-list-page";
import type { LmsCategory, LmsStaffCourseRow } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";

const state = vi.hoisted(() => ({
  categories: [] as unknown[],
  courses: [] as unknown[],
  order: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
}));

vi.mock("@/lib/api/lms/staff", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/staff")>()),
  useStaffCategories: () => ({ data: state.categories, isPending: false, isError: false, refetch: vi.fn() }),
  useStaffCourses: () => ({ data: state.courses, isPending: false, isError: false, refetch: vi.fn() }),
  useStaffPayments: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useOrderCategories: () => ({ mutate: state.order, isPending: false }),
  useSaveCategory: () => ({ mutate: state.save, isPending: false }),
  useDeleteCategory: () => ({ mutate: state.remove, isPending: false }),
  useCreateCourse: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useMarkReviewed: () => ({ mutate: vi.fn(), isPending: false }),
}));

const cat = (over: Partial<LmsCategory> & Pick<LmsCategory, "id" | "titleEn">): LmsCategory => ({
  titleBn: over.titleEn,
  position: 0,
  courseCount: 0,
  parentId: null,
  ...over,
});

beforeEach(() => {
  state.order.mockReset();
  state.save.mockReset();
  state.remove.mockReset();
  state.categories = [
    cat({ id: "law", titleEn: "Law", position: 0, courseCount: 0 }),
    cat({ id: "bar", titleEn: "Bar exam", position: 0, parentId: "law" }),
    cat({ id: "written", titleEn: "Written", position: 0, parentId: "bar", courseCount: 1 }),
    cat({ id: "maths", titleEn: "Maths", position: 1 }),
  ];
});

function rowOf(title: string): HTMLElement {
  return screen.getAllByRole("row").find((row) => within(row).queryByText(title, { exact: false }) !== null) as HTMLElement;
}

describe("staff course categories as a tree (V113)", () => {
  it("lists a subcategory under its parent, in tree order", () => {
    renderWithProviders(<CategoriesPage />, { user: fixtures.masterAdmin, locale: "en" });
    const titles = screen.getAllByRole("row").slice(1).map((row) => row.textContent ?? "");
    expect(titles[0]).toContain("Law");
    expect(titles[1]).toContain("Bar exam");
    expect(titles[2]).toContain("Written");
    expect(titles[3]).toContain("Maths");
  });

  it("moves only within the siblings of the same parent", () => {
    renderWithProviders(<CategoriesPage />, { user: fixtures.masterAdmin, locale: "en" });
    // Bar exam is the only child of Law, so both arrows are off.
    const bar = rowOf("Bar exam");
    expect(within(bar).getByRole("button", { name: en.staff.moveUp })).toBeDisabled();
    expect(within(bar).getByRole("button", { name: en.staff.moveDown })).toBeDisabled();
    // Maths is the second top-level category: moving it up swaps it with Law, and sends the top level as null.
    fireEvent.click(within(rowOf("Maths")).getByRole("button", { name: en.staff.moveUp }));
    expect(state.order).toHaveBeenLastCalledWith({ parentId: null, ids: ["maths", "law"] });
  });

  it("refuses to delete a category with subcategories", () => {
    renderWithProviders(<CategoriesPage />, { user: fixtures.masterAdmin, locale: "en" });
    expect(within(rowOf("Law")).getByRole("button", { name: en.staff.remove })).toBeDisabled();
    expect(within(rowOf("Written")).getByRole("button", { name: en.staff.remove })).toBeDisabled();
    expect(within(rowOf("Maths")).getByRole("button", { name: en.staff.remove })).toBeEnabled();
  });

  it("offers as the parent only categories that are not the category or under it", () => {
    renderWithProviders(<CategoriesPage />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.click(within(rowOf("Law")).getByRole("button", { name: en.staff.edit }));
    const parent = screen.getByRole("combobox");
    expect(within(parent).getAllByRole("option").map((option) => option.textContent)).toEqual([en.staff.topLevel, "Maths"]);
  });

  it("saves a new subcategory with its parent", () => {
    renderWithProviders(<CategoriesPage />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.click(within(rowOf("Maths")).getByRole("button", { name: en.staff.newSubcategory }));
    const parent = screen.getByRole("combobox") as HTMLSelectElement;
    expect(parent.value).toBe("maths");
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "Sub" } });
    fireEvent.change(screen.getAllByRole("textbox")[1], { target: { value: "উপ" } });
    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));
    expect(state.save).toHaveBeenLastCalledWith({ titleEn: "Sub", titleBn: "উপ", parentId: "maths" }, expect.anything());
  });
});

describe("course pickers show the path", () => {
  it("labels a course's category with its path on the staff list", () => {
    state.courses = [
      {
        id: "c1",
        titleEn: "Course one",
        titleBn: "কোর্স এক",
        status: "PUBLISHED",
        categoryId: "written",
        price: 0,
        enrolled: 0,
        income: 0,
        changesWaiting: false,
        updatedAt: "2026-12-01T00:00:00Z",
        instructorUserIds: [],
      } satisfies LmsStaffCourseRow,
    ];
    renderWithProviders(<CoursesListPage />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getByText("Law › Bar exam › Written")).toBeInTheDocument();
  });
});
