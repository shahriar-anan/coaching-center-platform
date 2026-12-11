import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CoursesDoorPage } from "@/components/lms/student/courses-door-page";
import { CourseCategoryPage } from "@/components/lms/student/course-category-page";
import { CoursePage } from "@/components/lms/student/course-page";
import type { LmsCategory, LmsCourseCard } from "@/lib/api/lms/types";
import { renderWithProviders, routerState } from "../helpers";
import { courseCard, courseDetail } from "./support";

const data = vi.hoisted(() => ({
  categories: [] as LmsCategory[],
  courses: [] as LmsCourseCard[],
}));
const calls = vi.hoisted(() => ({ courses: [] as unknown[][] }));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useLmsCategories: () => ({ data: data.categories, isPending: false, isError: false, refetch: vi.fn() }),
  useLmsCourses: (...args: unknown[]) => {
    calls.courses.push(args);
    return { data: data.courses, isPending: false, isError: false, refetch: vi.fn() };
  },
  useLmsCourse: () => ({ data: { ...courseDetail(), categoryId: "bar" }, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useCourseFavourite: () => ({ mutate: vi.fn(), isPending: false }),
  useEnrolFree: () => ({ mutate: vi.fn(), isPending: false }),
}));

const cat = (over: Partial<LmsCategory> & Pick<LmsCategory, "id" | "titleEn">): LmsCategory => ({
  titleBn: over.titleEn,
  position: 0,
  courseCount: 0,
  parentId: null,
  ...over,
});

beforeEach(() => {
  calls.courses = [];
  data.categories = [
    cat({ id: "law", titleEn: "Law", position: 0, courseCount: 1, branchCourseCount: 3 }),
    cat({ id: "bar", titleEn: "Bar exam", position: 0, courseCount: 1, branchCourseCount: 2, parentId: "law" }),
    cat({ id: "written", titleEn: "Written", position: 0, courseCount: 1, branchCourseCount: 1, parentId: "bar" }),
    cat({ id: "maths", titleEn: "Maths", position: 1 }),
  ];
  data.courses = [courseCard({ id: "paid", titleEn: "Paid course", enrolled: true }), courseCard({ id: "free", titleEn: "Free course", pricing: { ...courseCard().pricing, free: true } })];
});

describe("Courses door (like the exam door)", () => {
  it("shows the top-level categories with their counts, and Coming soon for an empty one", () => {
    renderWithProviders(<CoursesDoorPage />, { locale: "en" });
    // The names also appear in the category list beside the cards (from desktop width), so each shows more than once.
    expect(screen.getAllByText("Law").length).toBeGreaterThan(0);
    expect(screen.getByText("1 subcategory · 3 courses")).toBeInTheDocument();
    expect(screen.getAllByText("Maths").length).toBeGreaterThan(0);
    expect(screen.getByText(en.catalog.comingSoon)).toBeInTheDocument();
  });

  it("does not show subcategories at the top level", () => {
    renderWithProviders(<CoursesDoorPage />, { locale: "en" });
    expect(screen.queryByText("Bar exam")).not.toBeInTheDocument();
  });
});

describe("course category page", () => {
  it("shows the subcategory cards and links them to their own page", () => {
    renderWithProviders(<CourseCategoryPage categoryId="law" />, { locale: "en" });
    const link = screen.getByRole("link", { name: /Bar exam/ });
    expect(link).toHaveAttribute("href", "/courses/c/bar");
  });

  it("puts the path from the Courses door in the breadcrumbs", () => {
    renderWithProviders(<CourseCategoryPage categoryId="written" />, { locale: "en" });
    const nav = screen.getByRole("navigation");
    expect(within(nav).getByRole("link", { name: en.catalog.title })).toHaveAttribute("href", "/courses");
    expect(within(nav).getByRole("link", { name: "Law" })).toHaveAttribute("href", "/courses/c/law");
    expect(within(nav).getByRole("link", { name: "Bar exam" })).toHaveAttribute("href", "/courses/c/bar");
  });

  it("lists only the category's own courses, with no subcategory switch", () => {
    renderWithProviders(<CourseCategoryPage categoryId="law" />, { locale: "en" });
    expect(calls.courses.at(-1)).toEqual(["law", "", true, false]);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("has no All, Free or Enrolled filter on the category page", () => {
    renderWithProviders(<CourseCategoryPage categoryId="maths" />, { locale: "en", route: "/courses/c/maths?view=FREE" });
    expect(screen.queryByRole("group", { name: en.catalog.view.label })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: en.catalog.view.enrolled })).not.toBeInTheDocument();
    // Every course is listed, whatever the address says.
    expect(screen.getAllByText("Paid course").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Free course").length).toBeGreaterThan(0);
  });

  it("the Courses page shows the top-level categories as cards only, with no side list beside them", () => {
    renderWithProviders(<CoursesDoorPage />, { locale: "en" });
    expect(screen.queryByRole("navigation", { name: "Categories" })).not.toBeInTheDocument();
    const cards = screen.getByRole("region", { name: en.catalog.categories });
    expect(within(cards).getAllByRole("link")[0]).toHaveTextContent("Law");
  });

  it("says so for an unknown category", () => {
    renderWithProviders(<CourseCategoryPage categoryId="nope" />, { locale: "en" });
    expect(screen.getByRole("link", { name: en.catalog.backToCourses })).toHaveAttribute("href", "/courses");
  });
});

describe("course page breadcrumbs", () => {
  it("climbs back through the course's category path", () => {
    renderWithProviders(<CoursePage courseId="c1" />, { locale: "en" });
    const nav = screen.getByRole("navigation");
    expect(within(nav).getByRole("link", { name: "Bar exam" })).toHaveAttribute("href", "/courses/c/bar");
    expect(within(nav).getByRole("link", { name: "Law" })).toHaveAttribute("href", "/courses/c/law");
  });
});
