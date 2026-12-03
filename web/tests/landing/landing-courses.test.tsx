import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LandingCourses } from "@/components/student/landing/courses";
import type { LmsCourseCard } from "@/lib/api/lms/types";
import en from "@/i18n/messages/en/landing";
import { renderWithProviders } from "../helpers";
import { courseCard } from "../lms/support";

/** The courses the mocked list returns (oldest first, as the API does) and the courses switch. */
const data = vi.hoisted(() => ({
  courses: [] as LmsCourseCard[],
  enabled: true,
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useLmsCourses: () => ({ data: data.courses, isPending: false, isError: false, refetch: vi.fn() }),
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

beforeEach(() => {
  data.courses = [];
  data.enabled = true;
});

describe("landing courses", () => {
  it("shows the newest four courses, newest first, with a See all link to /courses", () => {
    data.courses = sixCourses();
    renderWithProviders(<LandingCourses />, { user: null, locale: "en" });

    const section = screen.getByRole("region", { name: en.coursesTitle });
    const cards = within(section).getAllByRole("listitem");
    expect(cards).toHaveLength(4);
    expect(within(cards[0]).getAllByText("Course six").length).toBeGreaterThan(0);
    expect(within(cards[1]).getAllByText("Course five").length).toBeGreaterThan(0);
    expect(within(cards[2]).getAllByText("Course four").length).toBeGreaterThan(0);
    expect(within(cards[3]).getAllByText("Course three").length).toBeGreaterThan(0);
    expect(within(section).queryByText("Course two")).not.toBeInTheDocument();

    expect(within(section).getByRole("link", { name: en.seeAll })).toHaveAttribute("href", "/courses");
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
