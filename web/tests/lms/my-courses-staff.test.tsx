import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { MyCoursesList } from "@/components/lms/student/my-courses-page";
import { CourseEditor } from "@/components/lms/staff/course-editor";
import { EnrolmentPage } from "@/components/lms/staff/enrolment-page";
import { GrantPage } from "@/components/lms/staff/grant-page";
import type { LmsMyCourse, LmsStaffCourse, LmsStaffEnrolment } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";
import { courseCard, enrolmentView, staffCourse, staffEnrolment } from "./support";

const saveSpy = vi.hoisted(() => vi.fn());
const actionSpy = vi.hoisted(() => vi.fn());
const data = vi.hoisted(() => ({
  mine: [] as LmsMyCourse[],
  course: null as LmsStaffCourse | null,
  enrolment: null as LmsStaffEnrolment | null,
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useMyLmsCourses: () => ({ data: data.mine, isPending: false, isError: false, refetch: vi.fn() }),
}));

vi.mock("@/lib/api/lms/staff", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/staff")>()),
  useStaffCourse: () => ({ data: data.course, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useStaffCourses: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useStaffCategories: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useSaveDraft: () => ({ mutate: saveSpy, isPending: false }),
  useCourseAction: () => ({ mutate: actionSpy, isPending: false }),
  useDeleteCourse: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
  useBatches: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useGrantCourse: () => ({ mutate: vi.fn(), isPending: false }),
  useStudentSearch: () => ({ data: [], isPending: false, isError: false, refetch: vi.fn() }),
  useStaffEnrolment: () => ({ data: data.enrolment, isPending: false, isError: false, error: null, refetch: vi.fn() }),
}));

beforeEach(() => {
  saveSpy.mockReset();
  actionSpy.mockReset();
  data.mine = [];
  data.course = staffCourse();
  data.enrolment = staffEnrolment();
});

describe("my courses (plan section 10)", () => {
  it("shows each course with its standing and the next instalment", () => {
    data.mine = [
      {
        course: courseCard(),
        enrolment: enrolmentView({ status: "OVERDUE" }),
        continueItem: null,
        nextItem: null,
      },
    ];
    renderWithProviders(<MyCoursesList />, { user: fixtures.student, locale: "en" });
    expect(screen.getAllByText("Course one").length).toBeGreaterThan(0);
    expect(screen.getAllByText(en.enrolment.status.OVERDUE).length).toBeGreaterThan(0);
  });
});

describe("course editor (plan section 11, D10)", () => {
  it("lets the Master Admin publish a saved draft, and not a System Admin", () => {
    const { unmount } = renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getByRole("button", { name: en.staff.publish })).toBeInTheDocument();
    unmount();
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.systemAdmin, locale: "en" });
    expect(screen.queryByRole("button", { name: en.staff.publish })).toBeNull();
  });

  it("saves the whole draft once a field changes", () => {
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    const title = screen.getAllByRole("textbox")[0];
    fireEvent.change(title, { target: { value: "New title" } });
    fireEvent.click(screen.getByRole("button", { name: en.staff.save }));
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(saveSpy.mock.calls[0][0]).toMatchObject({ titleEn: "New title" });
  });

  it("shows the staged revision waiting for the Master Admin, who can publish it", () => {
    data.course = staffCourse({
      status: "PUBLISHED",
      publishedAt: "2026-11-01T00:00:00Z",
      staged: { ...staffCourse().live, titleEn: "Staged title" },
      stagedAt: "2026-11-20T00:00:00Z",
      stagedBy: "System Admin",
    });
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getByText(en.staff.changesWaiting)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.staff.publish })).toBeInTheDocument();
  });

  it("does not publish a staged revision for a System Admin, who may only discard it", () => {
    data.course = staffCourse({
      status: "PUBLISHED",
      publishedAt: "2026-11-01T00:00:00Z",
      staged: { ...staffCourse().live, titleEn: "Staged title" },
      stagedAt: "2026-11-20T00:00:00Z",
    });
    renderWithProviders(<CourseEditor id="c1" />, { user: fixtures.systemAdmin, locale: "en" });
    expect(screen.queryByRole("button", { name: en.staff.publish })).toBeNull();
    expect(screen.getByRole("button", { name: en.staff.discardStaged })).toBeInTheDocument();
  });
});

describe("enrolment page actions per role (plan section 7)", () => {
  it("a System Admin records payments but cannot refund or void", () => {
    renderWithProviders(<EnrolmentPage courseId="c1" enrolmentId="enr-1" />, { user: fixtures.systemAdmin, locale: "en" });
    expect(screen.getByRole("button", { name: en.staff.recordPayment })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: en.staff.refund })).toBeNull();
    expect(screen.queryByRole("button", { name: en.staff.void })).toBeNull();
  });

  it("the Master Admin can also refund and void", () => {
    renderWithProviders(<EnrolmentPage courseId="c1" enrolmentId="enr-1" />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.getByRole("button", { name: en.staff.refund })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: en.staff.void }).length).toBeGreaterThan(0);
  });
});

describe("give a course (plan section 7, grant)", () => {
  it("only the Master Admin sees the grant form", () => {
    const { unmount } = renderWithProviders(<GrantPage />, { user: fixtures.systemAdmin, locale: "en" });
    expect(screen.getByText(en.staff.grantMasterOnly)).toBeInTheDocument();
    unmount();
    renderWithProviders(<GrantPage />, { user: fixtures.masterAdmin, locale: "en" });
    expect(screen.queryByText(en.staff.grantMasterOnly)).toBeNull();
  });
});
