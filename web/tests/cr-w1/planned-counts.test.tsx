import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/courses";
import { CourseEditor } from "@/components/lms/staff/course-editor";
import { CourseCard } from "@/components/lms/student/course-card";
import { CoursePage } from "@/components/lms/student/course-page";
import type { LmsStaffCourse } from "@/lib/api/lms/types";
import { ErrorBody, fixtures, mockApi, renderWithProviders } from "../helpers";
import { courseCard, courseDetail, staffCourse } from "../lms/support";

const COURSE = "/api/v1/staff/lms/courses/c1";

/** A field's label, with the "* (required)" suffix the required fields add. */
function labelled(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
}

let current: LmsStaffCourse;

beforeEach(() => {
  current = staffCourse({ status: "DRAFT" });
});

describe("F2: planned classes and exams in the editor", () => {
  it("shows the API's field errors under the planned numbers when a save is refused", async () => {
    mockApi({
      [`GET ${COURSE}`]: () => current,
      "GET /api/v1/staff/lms/categories": [],
      [`PUT ${COURSE}/draft`]: () =>
        new ErrorBody(400, {
          code: "VALIDATION_FAILED",
          message: "Check the form.",
          fieldErrors: [
            { field: "plannedClasses", message: "Enter the number of classes." },
            { field: "plannedExams", message: "Enter the number of exams." },
          ],
        } as unknown as { code: string; message: string }),
    });
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.change(await screen.findByLabelText(labelled(en.staff.titleEn)), { target: { value: "New title" } });

    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));

    expect(await screen.findByText("Enter the number of classes.")).toBeInTheDocument();
    expect(screen.getByText("Enter the number of exams.")).toBeInTheDocument();
  });

  it("saves the planned numbers exactly as typed", async () => {
    const { calls } = mockApi({
      [`GET ${COURSE}`]: () => current,
      "GET /api/v1/staff/lms/categories": [],
      [`PUT ${COURSE}/draft`]: ({ body }: { body: unknown }) => {
        current = staffCourse({ status: "DRAFT", live: body as LmsStaffCourse["live"] });
        return current;
      },
    });
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    fireEvent.change(await screen.findByLabelText(labelled(en.staff.plannedClasses)), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(labelled(en.staff.plannedExams)), { target: { value: "5" } });

    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));

    await waitFor(() => expect(calls.some((call) => call.method === "PUT")).toBe(true));
    const put = calls.find((call) => call.method === "PUT");
    expect(put?.body).toMatchObject({ plannedClasses: 15, plannedExams: 5 });
  });
});

describe("F2: the course card and the course page", () => {
  it("shows the planned numbers, not the uploaded counts", () => {
    renderWithProviders(<CourseCard course={courseCard({ classCount: 2, examCount: 1, plannedClasses: 15, plannedExams: 5 })} />, {
      locale: "en",
    });
    expect(screen.getByText("15 classes")).toBeInTheDocument();
    expect(screen.getByText("5 exams")).toBeInTheDocument();
    expect(screen.queryByText("2 classes")).toBeNull();
  });

  it("hides the exams when the planned number is 0", () => {
    renderWithProviders(<CourseCard course={courseCard({ classCount: 2, examCount: 1, plannedClasses: 15, plannedExams: 0 })} />, {
      locale: "en",
    });
    expect(screen.getByText("15 classes")).toBeInTheDocument();
    expect(screen.queryByText(/\bexams?\b/)).toBeNull();
  });

  it("keeps showing the uploaded counts for a course saved before the numbers existed", () => {
    renderWithProviders(<CourseCard course={courseCard({ classCount: 2, examCount: 1 })} />, { locale: "en" });
    expect(screen.getByText("2 classes")).toBeInTheDocument();
    expect(screen.getByText("1 exam")).toBeInTheDocument();
  });

  it("shows the planned numbers on the course page", async () => {
    mockApi({
      "GET /api/v1/lms/courses/c1": courseDetail({ signedIn: false, plannedClasses: 15, plannedExams: 5 }),
      "GET /api/v1/lms/categories": [],
    });
    renderWithProviders(<CoursePage courseId="c1" />, { locale: "en" });
    expect((await screen.findAllByText("15 classes")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("5 exams").length).toBeGreaterThan(0);
    expect(screen.queryByText("4 classes")).toBeNull();
  });
});
