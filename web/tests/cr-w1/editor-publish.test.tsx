import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CourseEditor } from "@/components/lms/staff/course-editor";
import type { LmsCourseDraft, LmsStaffCourse } from "@/lib/api/lms/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";
import { staffCourse } from "../lms/support";

const COURSE = "/api/v1/staff/lms/courses/c1";

/** The API leaves null fields out of its JSON, so the saved answer has a shorter shape than the draft that was typed. */
function asServerDraft(draft: LmsCourseDraft): LmsCourseDraft {
  return Object.fromEntries(Object.entries(draft).filter(([, value]) => value !== null && value !== undefined)) as LmsCourseDraft;
}

/** A field's label, with the "* (required)" suffix the required fields add. */
function labelled(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
}

let current: LmsStaffCourse;

beforeEach(() => {
  current = staffCourse({ status: "DRAFT" });
  mockApi({
    [`GET ${COURSE}`]: () => current,
    "GET /api/v1/staff/lms/categories": [],
    [`PUT ${COURSE}/draft`]: ({ body }: { body: unknown }) => {
      current = staffCourse({ status: "DRAFT", live: asServerDraft(body as LmsCourseDraft) });
      return current;
    },
  });
});

describe("F1: Publish right after Save", () => {
  it("shows Publish as soon as the save succeeds, with no reload", async () => {
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.change(await screen.findByLabelText(labelled(en.staff.titleEn)), { target: { value: "New title" } });
    expect(screen.queryByRole("button", { name: en.staff.publish })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));

    await waitFor(() => expect(screen.getByRole("button", { name: en.staff.publish })).toBeInTheDocument());
  });

  it("hides Publish again as soon as the admin types after a save", async () => {
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    const title = await screen.findByLabelText(labelled(en.staff.titleEn));
    fireEvent.change(title, { target: { value: "New title" } });
    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));
    await waitFor(() => expect(screen.getByRole("button", { name: en.staff.publish })).toBeInTheDocument());

    fireEvent.change(title, { target: { value: "Another title" } });

    expect(screen.queryByRole("button", { name: en.staff.publish })).toBeNull();
  });
});
