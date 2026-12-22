import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CoursePage } from "@/components/lms/student/course-page";
import type { LmsCourseDetail } from "@/lib/api/lms/types";
import { mockApi, renderWithProviders } from "../helpers";
import { courseDetail } from "../lms/support";

const DISCOUNTED = { price: 3000, discountPercent: 10, discountEndsAt: null, effectivePrice: 2700, free: false, moduleOnly: false };

/** Renders the course page for a visitor who is not signed in, with the given course. */
async function renderCourse(course: LmsCourseDetail) {
  mockApi({
    "GET /api/v1/lms/courses/c1": course,
    "GET /api/v1/lms/categories": [],
  });
  renderWithProviders(<CoursePage courseId="c1" />, { locale: "en" });
  // The page is ready once the purchase card shows.
  await screen.findAllByText(en.page.fullCourse);
}

describe("F3c: the course page's price block", () => {
  it("says 'if paid in full' beside the discounted price when there are instalment options", async () => {
    await renderCourse(courseDetail({ signedIn: false, pricing: DISCOUNTED }));
    expect(screen.getAllByText(en.page.ifPaidInFull).length).toBeGreaterThan(0);
  });

  it("does not say it when the course has no instalment options", async () => {
    await renderCourse(courseDetail({ signedIn: false, pricing: DISCOUNTED, options: [] }));
    expect(screen.queryByText(en.page.ifPaidInFull)).toBeNull();
  });

  it("does not say it when no discount is on", async () => {
    await renderCourse(
      courseDetail({
        signedIn: false,
        pricing: { price: 3000, discountPercent: null, discountEndsAt: null, effectivePrice: 3000, free: false, moduleOnly: false },
      }),
    );
    expect(screen.queryByText(en.page.ifPaidInFull)).toBeNull();
  });
});
