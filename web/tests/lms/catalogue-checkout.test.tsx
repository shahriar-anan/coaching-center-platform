import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CoursesDoorPage } from "@/components/lms/student/courses-door-page";
import { CourseCategoryPage } from "@/components/lms/student/course-category-page";
import { CheckoutPage } from "@/components/lms/student/checkout-page";
import type { LmsCategory, LmsCourseDetail } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";
import { courseCard, courseDetail } from "./support";

const start = vi.hoisted(() => ({ mutate: vi.fn(), isPending: false }));
const data = vi.hoisted(() => ({
  categories: [] as LmsCategory[],
  courses: [] as unknown[],
  detail: null as LmsCourseDetail | null,
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useStartOrder: () => start,
  useLmsCategories: () => ({ data: data.categories, isPending: false, isError: false, refetch: vi.fn() }),
  useLmsCourses: () => ({ data: data.courses, isPending: false, isError: false, refetch: vi.fn() }),
  useLmsCourse: () => ({ data: data.detail, isPending: false, isError: false, error: null, refetch: vi.fn() }),
}));

/** The English text of a template before its first `{name}`, to match a button by its start. */
function startOf(template: string): RegExp {
  return new RegExp(`^${template.split(/\{\w+\}/)[0].trim().replace(/[()]/g, "\\$&")}`);
}

beforeEach(() => {
  start.mutate.mockReset();
  data.categories = [{ id: "cat1", titleEn: "Science", titleBn: "বিজ্ঞান", position: 0, courseCount: 1, parentId: null }];
  data.courses = [courseCard()];
  data.detail = courseDetail();
});

describe("course catalogue (plan section 10, V113 doors)", () => {
  it("the Courses door lists its top-level categories", () => {
    renderWithProviders(<CoursesDoorPage />, { locale: "en" });
    expect(screen.getAllByText("Science").length).toBeGreaterThan(0);
  });

  it("a category lists its published courses", () => {
    renderWithProviders(<CourseCategoryPage categoryId="cat1" />, { locale: "en" });
    expect(screen.getAllByText("Course one").length).toBeGreaterThan(0);
  });
});

describe("checkout (plan section 7)", () => {
  it("buys the full course at the price shown", () => {
    renderWithProviders(<CheckoutPage courseId="c1" />, { user: fixtures.student, locale: "en" });
    fireEvent.click(screen.getByRole("button", { name: startOf(en.checkout.pay) }));
    expect(start.mutate).toHaveBeenLastCalledWith(
      { courseId: "c1", purpose: "FULL", optionId: null },
      expect.any(Object),
    );
  });

  it("buys an instalment option, with its first part to pay now", () => {
    renderWithProviders(<CheckoutPage courseId="c1" />, { user: fixtures.student, locale: "en" });
    fireEvent.click(screen.getAllByRole("radio")[1]);
    expect(screen.getByRole("button", { name: startOf(en.checkout.pay) })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: startOf(en.checkout.pay) }));
    expect(start.mutate).toHaveBeenLastCalledWith(
      { courseId: "c1", purpose: "INSTALMENT", optionId: "opt-2" },
      expect.any(Object),
    );
  });

  it("asks a visitor to sign in first", () => {
    renderWithProviders(<CheckoutPage courseId="c1" />, { locale: "en" });
    expect(screen.queryByRole("button", { name: startOf(en.checkout.pay) })).toBeNull();
    expect(screen.getByRole("link", { name: en.checkout.signInButton })).toBeInTheDocument();
  });
});
