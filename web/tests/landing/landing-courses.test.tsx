import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LandingCourses } from "@/components/student/landing/courses";
import type { LmsCategory, LmsCourseCard } from "@/lib/api/lms/types";
import { courseCategoryCards } from "@/components/student/landing/courses";
import en from "@/i18n/messages/en/landing";
import { renderWithProviders } from "../helpers";
import { courseCard } from "../lms/support";

/** The courses the mocked list returns (oldest first, as the API does) and the courses switch. */
const data = vi.hoisted(() => ({
  courses: [] as LmsCourseCard[],
  categories: [] as LmsCategory[],
  enabled: true,
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useLmsCourses: () => ({ data: data.courses, isPending: false, isError: false, refetch: vi.fn() }),
  useLmsCategories: () => ({ data: data.categories, isPending: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get coursesEnabled() {
    return data.enabled;
  },
}));

/** Six courses, oldest first: "Course one" is the oldest and "Course six" the newest. */
function sixCourses(): LmsCourseCard[] {
  return ["one", "two", "three", "four", "five", "six"].map((word, index) =>
    courseCard({ id: `c${index + 1}`, titleEn: `Course ${word}`, titleBn: `কোর্স ${index + 1}` }),
  );
}

function category(over: Partial<LmsCategory> & Pick<LmsCategory, "id">): LmsCategory {
  return { titleEn: over.id, titleBn: over.id, position: 0, courseCount: 0, parentId: null, ...over };
}

const FREE = { price: null, discountPercent: null, discountEndsAt: null, effectivePrice: null, free: true, moduleOnly: false };

beforeEach(() => {
  data.courses = [];
  data.categories = [];
  data.enabled = true;
});

describe("landing courses", () => {
  it("lists the top-level course categories under All, each with its count and lowest price", () => {
    data.courses = [
      courseCard({ id: "a", categoryId: "law" }),
      courseCard({ id: "b", categoryId: "law-sub", pricing: { ...courseCard().pricing, price: 2000, effectivePrice: 1500, discountPercent: 25 } }),
      courseCard({ id: "c", categoryId: "bar", pricing: FREE }),
    ];
    data.categories = [
      category({ id: "bar", titleEn: "Bar", position: 2, branchCourseCount: 1 }),
      category({ id: "law", titleEn: "Law", position: 1, branchCourseCount: 2 }),
      category({ id: "law-sub", parentId: "law", branchCourseCount: 1 }),
      category({ id: "empty", position: 3, branchCourseCount: 0 }),
    ];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });

    const section = screen.getByRole("region", { name: en.coursesTitle });
    expect(within(section).getByRole("button", { name: en.courseViewAll })).toHaveAttribute("aria-pressed", "true");
    const rows = within(section).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const law = within(rows[0]).getByRole("link");
    expect(law).toHaveAttribute("href", "/courses/c/law");
    expect(law).toHaveTextContent("Law");
    expect(law).toHaveTextContent("2 courses");
    expect(law).toHaveTextContent(en.categoryFrom.replace("{price}", "৳1,500.00"));
    expect(within(rows[1]).getByRole("link")).toHaveTextContent("Free");
    expect(within(section).getByRole("link", { name: en.seeAll })).toHaveAttribute("href", "/courses");
  });

  it("shows the course cards under Free and Paid, newest first, up to eight", async () => {
    data.courses = [
      ...Array.from({ length: 10 }, (_, index) => courseCard({ id: `p${index + 1}`, titleEn: `Paid ${index + 1}` })),
      courseCard({ id: "f1", titleEn: "Free one", pricing: FREE }),
    ];
    data.categories = [category({ id: "cat1", branchCourseCount: 11 })];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    const section = screen.getByRole("region", { name: en.coursesTitle });

    await userEvent.click(within(section).getByRole("button", { name: en.courseViewPaid }));
    const paid = within(section).getAllByRole("listitem");
    expect(paid).toHaveLength(8);
    expect(within(paid[0]).getAllByText("Paid 10").length).toBeGreaterThan(0);
    expect(within(section).queryByText("Free one")).not.toBeInTheDocument();

    await userEvent.click(within(section).getByRole("button", { name: en.courseViewFree }));
    const free = within(section).getAllByRole("listitem");
    expect(free).toHaveLength(1);
    expect(within(free[0]).getAllByText("Free one").length).toBeGreaterThan(0);
  });

  it("says so when a view has no course", async () => {
    data.courses = sixCourses();
    data.categories = [category({ id: "cat1", branchCourseCount: 6 })];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    await userEvent.click(screen.getByRole("button", { name: en.courseViewFree }));
    expect(screen.getByText(en.coursesEmptyFree)).toBeInTheDocument();
  });

  it("shows the newest cards under All when no category is set up", () => {
    data.courses = sixCourses().map((course) => ({ ...course, categoryId: null }));
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    const cards = within(screen.getByRole("region", { name: en.coursesTitle })).getAllByRole("listitem");
    expect(cards).toHaveLength(6);
    expect(within(cards[0]).getAllByText("Course six").length).toBeGreaterThan(0);
  });

  it("counts a course in a subcategory toward its top-level category", () => {
    const cards = courseCategoryCards(
      [category({ id: "top" }), category({ id: "mid", parentId: "top" }), category({ id: "leaf", parentId: "mid" })],
      [courseCard({ id: "x", categoryId: "leaf" })],
    );
    expect(cards).toEqual([expect.objectContaining({ courseCount: 1, fromPrice: 3000, hasFree: false })]);
  });

  it("renders nothing when there are no courses", () => {
    data.courses = [];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });

    expect(screen.queryByRole("region", { name: en.coursesTitle })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: en.seeAll })).not.toBeInTheDocument();
  });

  it("renders nothing when the courses switch is off, even with courses", () => {
    data.courses = sixCourses();
    data.enabled = false;
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });

    expect(screen.queryByRole("region", { name: en.coursesTitle })).not.toBeInTheDocument();
    expect(screen.queryByText("Course six")).not.toBeInTheDocument();
  });
});
