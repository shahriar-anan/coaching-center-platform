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
  function setup() {
    data.courses = [
      courseCard({ id: "a", titleEn: "Law paid", categoryId: "law" }),
      courseCard({ id: "b", titleEn: "Law sub paid", categoryId: "law-sub" }),
      courseCard({ id: "c", titleEn: "Bar free", categoryId: "bar", pricing: FREE }),
      courseCard({ id: "d", titleEn: "Bar paid", categoryId: "bar" }),
    ];
    data.categories = [
      category({ id: "bar", titleEn: "Bar", position: 2, branchCourseCount: 2 }),
      category({ id: "law", titleEn: "Law", position: 1, branchCourseCount: 2 }),
      category({ id: "law-sub", titleEn: "Law sub", parentId: "law", branchCourseCount: 1 }),
      category({ id: "empty", titleEn: "Empty", position: 3, branchCourseCount: 0 }),
    ];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    return screen.getByRole("region", { name: en.coursesTitle });
  }

  it("tabs are All and the main categories only, and All shows the newest cards", () => {
    const section = setup();
    const tabs = within(within(section).getByRole("group", { name: en.courseCategoryLabel })).getAllByRole("button");
    expect(tabs.map((tab) => tab.textContent)).toEqual([en.courseViewAll, "Law", "Bar"]);
    expect(tabs[0]).toHaveAttribute("aria-pressed", "true");
    const cards = within(section).getAllByRole("listitem");
    expect(cards).toHaveLength(4);
    expect(within(cards[0]).getAllByText("Bar paid").length).toBeGreaterThan(0);
    expect(within(section).getByRole("link", { name: en.seeAll })).toHaveAttribute("href", "/courses");
  });

  it("shows at most four main categories", () => {
    data.courses = ["a", "b", "c", "d", "e", "f"].map((id) => courseCard({ id, categoryId: "cat-" + id }));
    data.categories = ["a", "b", "c", "d", "e", "f"].map((id, index) =>
      category({ id: "cat-" + id, titleEn: "Cat " + id, position: index, branchCourseCount: 1 }),
    );
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    const group = screen.getByRole("group", { name: en.courseCategoryLabel });
    expect(within(group).getAllByRole("button")).toHaveLength(5);
  });

  it("a category tab shows the cards of its branch, subcategories included, and points See all at it", async () => {
    const section = setup();
    await userEvent.click(within(section).getByRole("button", { name: "Law" }));
    const cards = within(section).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(section).queryByText("Bar free")).not.toBeInTheDocument();
    expect(within(section).getByRole("link", { name: en.seeAll })).toHaveAttribute("href", "/courses/c/law");
  });

  it("the Free and Paid toggles filter inside the chosen category and turn off on a second press", async () => {
    const section = setup();
    await userEvent.click(within(section).getByRole("button", { name: "Bar" }));
    await userEvent.click(within(section).getByRole("button", { name: en.courseViewFree }));
    expect(within(section).getAllByRole("listitem")).toHaveLength(1);
    expect(within(section).getByRole("button", { name: en.courseViewFree })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(section).getByRole("button", { name: en.courseViewPaid }));
    expect(within(section).getByRole("button", { name: en.courseViewFree })).toHaveAttribute("aria-pressed", "false");
    expect(within(section).getAllByRole("listitem")).toHaveLength(1);
    expect(within(section).getAllByText("Bar paid").length).toBeGreaterThan(0);

    await userEvent.click(within(section).getByRole("button", { name: en.courseViewPaid }));
    expect(within(section).getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows up to eight cards", () => {
    data.courses = Array.from({ length: 10 }, (_, index) => courseCard({ id: "p" + (index + 1), titleEn: "Paid " + (index + 1) }));
    data.categories = [category({ id: "cat1", branchCourseCount: 10 })];
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });
    expect(within(screen.getByRole("region", { name: en.coursesTitle })).getAllByRole("listitem")).toHaveLength(8);
  });

  it("says so when a choice has no course", async () => {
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
