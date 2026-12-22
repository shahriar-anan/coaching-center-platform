import type { LmsCourseCard } from "@/lib/api/lms/types";

/**
 * The tabs of a course category (the same look as the exam tabs, with Free and Enrolled in place of Live and Archived). The tab
 * lives in `?view=`, as on the exam pages.
 */
export const COURSE_VIEWS = ["ALL", "FREE", "ENROLLED"] as const;

export type CourseView = (typeof COURSE_VIEWS)[number];

/** Reads `?view=` without regard to case. Absent or unknown is All. */
export function parseCourseView(value: string | null | undefined): CourseView {
  const upper = value?.trim().toUpperCase();
  return COURSE_VIEWS.find((view) => view === upper) ?? "ALL";
}

/** Writes the tab into a copy of a query. All is no parameter, so the default URL stays as it was. */
export function withCourseView(params: URLSearchParams, view: CourseView): URLSearchParams {
  const next = new URLSearchParams(params);
  if (view === "ALL") {
    next.delete("view");
  } else {
    next.set("view", view);
  }
  return next;
}

/**
 * The class and exam numbers a course shows: the numbers the admin typed for it, or the uploaded counts when it was saved before
 * those numbers existed (F2).
 */
export function shownCounts(course: Pick<LmsCourseCard, "classCount" | "examCount" | "plannedClasses" | "plannedExams">): { classes: number; exams: number } {
  return { classes: course.plannedClasses ?? course.classCount, exams: course.plannedExams ?? course.examCount };
}

/** Whether a course shows under a tab: Free is a course with no price, Enrolled one the student is in. */
export function matchesCourseView(course: Pick<LmsCourseCard, "pricing" | "enrolled">, view: CourseView): boolean {
  if (view === "FREE") return course.pricing.free;
  if (view === "ENROLLED") return course.enrolled;
  return true;
}
