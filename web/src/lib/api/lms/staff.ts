"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lmsRequest } from "@/lib/api/lms/request";
import type {
  LmsAnnouncement,
  LmsBatchHit,
  LmsCategory,
  LmsCourseDraft,
  LmsCreateCourse,
  LmsExamRef,
  LmsGrantRequest,
  LmsGrantResult,
  LmsInstructor,
  LmsPackageInput,
  LmsPayment,
  LmsRecordPayment,
  LmsReview,
  LmsStaffCourse,
  LmsStaffCourseRow,
  LmsStaffEnrolment,
  LmsStaffEnrolmentRow,
  LmsStaffInstructorAccount,
  LmsStaffPackage,
  LmsStaffPackageCourse,
  LmsStaffQuestion,
  LmsStudentEnrolment,
  LmsStudentHit,
  LmsWatchRow,
  LmsYoutubeCheck,
} from "@/lib/api/lms/types";

const BASE = "/api/v1/staff/lms";

export const staffLmsKeys = {
  all: ["lms"] as const,
  courses: ["lms", "staff", "courses"] as const,
  course: (id: string) => ["lms", "staff", "course", id] as const,
  categories: ["lms", "staff", "categories"] as const,
  instructors: ["lms", "staff", "instructors"] as const,
  accounts: ["lms", "staff", "accounts"] as const,
  enrolments: (id: string) => ["lms", "staff", "enrolments", id] as const,
  watch: (id: string) => ["lms", "staff", "watch", id] as const,
  enrolment: (id: string) => ["lms", "staff", "enrolment", id] as const,
  payments: (review: string | null) => ["lms", "staff", "payments", review] as const,
  questions: (id: string) => ["lms", "staff", "questions", id] as const,
  reviews: (id: string) => ["lms", "staff", "reviews", id] as const,
  announcements: (id: string) => ["lms", "staff", "announcements", id] as const,
  packages: ["lms", "staff", "packages"] as const,
  packageOptions: ["lms", "staff", "packages", "course-options"] as const,
};

/** A mutation that refreshes every course query when it succeeds. Staff edits touch the student views too. */
function useLmsMutation<I, O = null>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: staffLmsKeys.all }),
  });
}

export function useStaffCourses(enabled = true) {
  return useQuery({ queryKey: staffLmsKeys.courses, enabled, queryFn: () => lmsRequest<LmsStaffCourseRow[]>(`${BASE}/courses`) });
}

export function useStaffCourse(id: string) {
  return useQuery({ queryKey: staffLmsKeys.course(id), queryFn: () => lmsRequest<LmsStaffCourse>(`${BASE}/courses/${id}`) });
}

export function useCreateCourse() {
  return useLmsMutation((input: LmsCreateCourse) => lmsRequest<{ id: string }>(`${BASE}/courses`, { method: "POST", body: input }));
}

/** Saves the whole draft. A published course keeps its live version; the save becomes the staged revision (D10). */
export function useSaveDraft(id: string) {
  return useLmsMutation((draft: LmsCourseDraft) => lmsRequest<LmsStaffCourse>(`${BASE}/courses/${id}/draft`, { method: "PUT", body: draft }));
}

export function useCourseAction(id: string) {
  return useLmsMutation((action: "publish" | "discard" | "archive" | "restore") =>
    lmsRequest<LmsStaffCourse>(`${BASE}/courses/${id}/${action}`, { method: "POST" }),
  );
}

export function useDeleteCourse(id: string) {
  return useLmsMutation(() => lmsRequest<null>(`${BASE}/courses/${id}`, { method: "DELETE" }));
}

export function useStaffCategories() {
  return useQuery({ queryKey: staffLmsKeys.categories, queryFn: () => lmsRequest<LmsCategory[]>(`${BASE}/categories`) });
}

/** One category, for its edit page. Disabled until an id is given. */
export function useStaffCategory(id: string | undefined) {
  return useQuery({
    queryKey: [...staffLmsKeys.categories, "one", id] as const,
    enabled: !!id,
    queryFn: () => lmsRequest<LmsCategory>(`${BASE}/categories/${id}`),
  });
}

/** Creates or renames a category. `parentId` is always sent: null is the top level, so a save never leaves the parent to chance (V113). */
export function useSaveCategory() {
  return useLmsMutation((input: { id?: string; titleEn: string; titleBn: string; parentId: string | null }) => {
    const { id, ...body } = input;
    return id
      ? lmsRequest<LmsCategory>(`${BASE}/categories/${id}`, { method: "PUT", body })
      : lmsRequest<LmsCategory>(`${BASE}/categories`, { method: "POST", body });
  });
}

/** Sets the order of one sibling group: the ids, in order, under `parentId` (null is the top level). */
export function useOrderCategories() {
  return useLmsMutation((input: { parentId: string | null; ids: string[] }) =>
    lmsRequest<null>(`${BASE}/categories/order`, { method: "POST", body: input }),
  );
}

export function useDeleteCategory() {
  return useLmsMutation((id: string) => lmsRequest<null>(`${BASE}/categories/${id}`, { method: "DELETE" }));
}

export function useStaffInstructors() {
  return useQuery({ queryKey: staffLmsKeys.instructors, queryFn: () => lmsRequest<LmsInstructor[]>(`${BASE}/instructors`) });
}

export function useInstructorAccounts() {
  return useQuery({ queryKey: staffLmsKeys.accounts, queryFn: () => lmsRequest<LmsStaffInstructorAccount[]>(`${BASE}/instructor-accounts`) });
}

export function useSaveInstructor() {
  return useLmsMutation((input: Omit<LmsInstructor, "id"> & { id?: string }) =>
    input.id
      ? lmsRequest<null>(`${BASE}/instructors/${input.id}`, { method: "PUT", body: input })
      : lmsRequest<null>(`${BASE}/instructors`, { method: "POST", body: input }),
  );
}

export function useCourseEnrolments(id: string, enabled = true) {
  return useQuery({
    queryKey: staffLmsKeys.enrolments(id),
    enabled,
    queryFn: () => lmsRequest<LmsStaffEnrolmentRow[]>(`${BASE}/courses/${id}/enrolments`),
  });
}

export function useWatchReport(id: string, enabled = true) {
  return useQuery({ queryKey: staffLmsKeys.watch(id), enabled, queryFn: () => lmsRequest<LmsWatchRow[]>(`${BASE}/courses/${id}/watch`) });
}

export function useStaffEnrolment(id: string) {
  return useQuery({ queryKey: staffLmsKeys.enrolment(id), queryFn: () => lmsRequest<LmsStaffEnrolment>(`${BASE}/enrolments/${id}`) });
}

export function useRecordPayment(enrolmentId: string) {
  return useLmsMutation((input: LmsRecordPayment) =>
    lmsRequest<null>(`${BASE}/enrolments/${enrolmentId}/payments`, { method: "POST", body: input }),
  );
}

export function useVoidPayment() {
  return useLmsMutation((input: { id: string; reason: string }) =>
    lmsRequest<null>(`${BASE}/payments/${input.id}/void`, { method: "POST", body: { reason: input.reason } }),
  );
}

export function useMarkReviewed() {
  return useLmsMutation((id: string) => lmsRequest<null>(`${BASE}/payments/${id}/reviewed`, { method: "POST" }));
}

export type StaffLmsPayment = LmsPayment & { student: LmsStudentHit };

export function useStaffPayments(review: "TO_REVIEW" | null) {
  return useQuery({
    queryKey: staffLmsKeys.payments(review),
    queryFn: () => lmsRequest<StaffLmsPayment[]>(`${BASE}/payments${review ? `?review=${review}` : ""}`),
  });
}

export function useEnrolmentAction(enrolmentId: string) {
  return useLmsMutation(
    (input: { action: "extend"; endsOn: string | null } | { action: "revoke"; reason: string } | { action: "refund"; amount: number; reason: string; method: string }) => {
      const { action, ...body } = input;
      return lmsRequest<null>(`${BASE}/enrolments/${enrolmentId}/${action}`, { method: "POST", body });
    },
  );
}

export function useGrantCourse() {
  return useLmsMutation((input: LmsGrantRequest) => lmsRequest<LmsGrantResult>(`${BASE}/grants`, { method: "POST", body: input }));
}

/** A student's enrolments in every course (the Courses section of the student page). */
export function useStudentEnrolments(studentId: string) {
  return useQuery({
    queryKey: ["lms", "staff", "student-enrolments", studentId],
    queryFn: () => lmsRequest<LmsStudentEnrolment[]>(`${BASE}/students/${studentId}/enrolments`),
  });
}

export function useStudentSearch(q: string) {
  return useQuery({
    queryKey: ["lms", "staff", "students", q],
    enabled: q.trim().length >= 2,
    queryFn: () => lmsRequest<LmsStudentHit[]>(`${BASE}/students?q=${encodeURIComponent(q.trim())}`),
  });
}

export function useBatches(enabled = true) {
  return useQuery({ queryKey: ["lms", "staff", "batches"], enabled, queryFn: () => lmsRequest<LmsBatchHit[]>(`${BASE}/batches`) });
}

export function useExamOptions(q: string) {
  return useQuery({
    queryKey: ["lms", "staff", "exam-options", q],
    queryFn: () => lmsRequest<LmsExamRef[]>(`${BASE}/exam-options?q=${encodeURIComponent(q.trim())}`),
  });
}

export function checkYoutube(url: string): Promise<LmsYoutubeCheck> {
  return lmsRequest<LmsYoutubeCheck>(`${BASE}/youtube?url=${encodeURIComponent(url)}`);
}

export function useStaffQuestions(courseId: string) {
  return useQuery({ queryKey: staffLmsKeys.questions(courseId), queryFn: () => lmsRequest<LmsStaffQuestion[]>(`${BASE}/courses/${courseId}/questions`) });
}

export function useAnswerQuestion() {
  return useLmsMutation((input: { id: string; body: string }) =>
    lmsRequest<null>(`${BASE}/questions/${input.id}/answers`, { method: "POST", body: { body: input.body } }),
  );
}

export function useHideQuestion() {
  return useLmsMutation((input: { id: string; hidden: boolean }) =>
    lmsRequest<null>(`${BASE}/questions/${input.id}/hide`, { method: "POST", body: { hidden: input.hidden } }),
  );
}

export function useStaffCourseReviews(courseId: string) {
  return useQuery({ queryKey: staffLmsKeys.reviews(courseId), queryFn: () => lmsRequest<LmsReview[]>(`${BASE}/courses/${courseId}/reviews`) });
}

export function useModerateReview() {
  return useLmsMutation((input: { id: string; status: "APPROVED" | "HIDDEN"; featured?: boolean }) =>
    lmsRequest<null>(`${BASE}/reviews/${input.id}/moderate`, { method: "POST", body: input }),
  );
}

export function useCourseAnnouncements(courseId: string) {
  return useQuery({
    queryKey: staffLmsKeys.announcements(courseId),
    queryFn: () => lmsRequest<LmsAnnouncement[]>(`${BASE}/courses/${courseId}/announcements`),
  });
}

export function usePostAnnouncement(courseId: string) {
  return useLmsMutation((input: Omit<LmsAnnouncement, "id" | "createdAt">) =>
    lmsRequest<null>(`${BASE}/courses/${courseId}/announcements`, { method: "POST", body: input }),
  );
}

/* ------------------------------------------------------------------ course packages */

export function useStaffPackages() {
  return useQuery({ queryKey: staffLmsKeys.packages, queryFn: () => lmsRequest<LmsStaffPackage[]>(`${BASE}/packages`) });
}

export function useStaffPackage(id: string | undefined) {
  return useQuery({
    queryKey: [...staffLmsKeys.packages, "one", id] as const,
    enabled: !!id,
    queryFn: () => lmsRequest<LmsStaffPackage>(`${BASE}/packages/${id}`),
  });
}

/** Paid, published courses: the ones a package may hold. */
export function usePackageCourseOptions() {
  return useQuery({
    queryKey: staffLmsKeys.packageOptions,
    queryFn: () => lmsRequest<LmsStaffPackageCourse[]>(`${BASE}/packages/course-options`),
  });
}

export function useSavePackage() {
  return useLmsMutation((input: LmsPackageInput & { id?: string }) => {
    const { id, ...body } = input;
    return id
      ? lmsRequest<LmsStaffPackage>(`${BASE}/packages/${id}`, { method: "PUT", body })
      : lmsRequest<LmsStaffPackage>(`${BASE}/packages`, { method: "POST", body });
  });
}

export function usePackageAction() {
  return useLmsMutation((input: { id: string; action: "publish" | "unpublish" }) =>
    lmsRequest<LmsStaffPackage>(`${BASE}/packages/${input.id}/${input.action}`, { method: "POST" }),
  );
}

export function useDeletePackage() {
  return useLmsMutation((id: string) => lmsRequest<null>(`${BASE}/packages/${id}`, { method: "DELETE" }));
}

export function useOrderPackages() {
  return useLmsMutation((ids: string[]) => lmsRequest<null>(`${BASE}/packages/order`, { method: "POST", body: { ids } }));
}
