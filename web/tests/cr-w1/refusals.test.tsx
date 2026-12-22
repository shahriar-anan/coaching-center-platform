import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CourseEditor } from "@/components/lms/staff/course-editor";
import { ErrorBody, fixtures, mockApi, renderWithProviders } from "../helpers";
import { staffCourse } from "../lms/support";

const COURSE = "/api/v1/staff/lms/courses/c1";

describe("course refusals from the API", () => {
  it.each([
    ["partOrder", en.errors.partOrder],
    ["discountBoth", en.errors.discountBoth],
  ])("shows the text of the %s refusal", async (key, text) => {
    mockApi({
      [`GET ${COURSE}`]: staffCourse({ status: "DRAFT" }),
      "GET /api/v1/staff/lms/categories": [],
      [`PUT ${COURSE}/draft`]: () =>
        new ErrorBody(409, { code: "LMS_REFUSED", message: `courses.errors.${key}` }),
    });
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.change(await screen.findByRole("textbox", { name: /^Title \(English\)/ }), { target: { value: "New title" } });

    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));

    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
