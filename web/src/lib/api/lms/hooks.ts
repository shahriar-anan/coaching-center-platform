"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lmsRequest } from "@/lib/api/lms/request";
import type {
  LmsCategory,
  LmsCourseCard,
  LmsCourseDetail,
  LmsItemDetail,
  LmsMyCourse,
  LmsOrderRequest,
  LmsOrderResult,
  LmsOrderStarted,
  LmsPackage,
  LmsPackageOrderResult,
  LmsPayment,
  LmsPlay,
  LmsProgressReport,
  LmsProgressResult,
  LmsQuestionList,
  LmsReview,
} from "@/lib/api/lms/types";
import { useSession } from "@/lib/auth/session-context";

/** Every course query starts with "lms", so one invalidation refreshes them all (after a payment, or a staff save). */
export const lmsKeys = {
  all: ["lms"] as const,
  categories: ["lms", "categories"] as const,
  courses: (category: string | null, q: string, branch = false) => ["lms", "courses", category, q, branch] as const,
  course: (id: string) => ["lms", "course", id] as const,
  reviews: (id: string) => ["lms", "reviews", id] as const,
  mine: ["lms", "mine"] as const,
  item: (id: string) => ["lms", "item", id] as const,
  questions: (id: string) => ["lms", "questions", id] as const,
  order: (tran: string) => ["lms", "order", tran] as const,
  payments: ["lms", "payments"] as const,
  packages: (category: string | null, course: string | null) => ["lms", "packages", category, course] as const,
  pack: (id: string) => ["lms", "package", id] as const,
  packageOrder: (tran: string) => ["lms", "package-order", tran] as const,
};

/**
 * Who is looking. The course routes answer differently for a visitor and for a signed-in student, so their queries wait until the
 * session has been restored after a page load (else the request leaves without a token) and are kept per viewer.
 */
function useViewer() {
  const { session } = useSession();
  return { ready: session.status !== "loading", id: session.user?.id ?? "visitor" };
}

/** Refreshes every course query. */
export function useLmsRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: lmsKeys.all });
}

export function useLmsCategories(enabled = true) {
  return useQuery({
    queryKey: lmsKeys.categories,
    enabled,
    queryFn: () => lmsRequest<LmsCategory[]>("/api/v1/lms/categories"),
    staleTime: 60_000,
  });
}

/** The published courses. With `branch` and a category, the courses of its subcategories count too (V113). */
export function useLmsCourses(category: string | null, q: string, enabled = true, branch = false) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (category && branch) params.set("branch", "true");
  if (q.trim()) params.set("q", q.trim());
  const query = params.toString();
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.courses(category, q.trim(), branch && !!category), viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsCourseCard[]>(`/api/v1/lms/courses${query ? `?${query}` : ""}`),
    staleTime: 30_000,
  });
}

export function useLmsCourse(id: string) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.course(id), viewer.id],
    enabled: viewer.ready,
    queryFn: () => lmsRequest<LmsCourseDetail>(`/api/v1/lms/courses/${id}`),
  });
}

export function useLmsReviews(id: string, enabled = true) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.reviews(id), viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsReview[]>(`/api/v1/lms/courses/${id}/reviews`),
  });
}

export function useMyLmsCourses(enabled = true) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.mine, viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsMyCourse[]>("/api/v1/me/lms/courses"),
  });
}

export function useLmsItem(id: string) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.item(id), viewer.id],
    enabled: viewer.ready,
    queryFn: () => lmsRequest<LmsItemDetail>(`/api/v1/me/lms/items/${id}`),
  });
}

/** The play token is asked for when the student presses play, never with the page (section 8). */
export function fetchPlay(itemId: string): Promise<LmsPlay> {
  return lmsRequest<LmsPlay>(`/api/v1/me/lms/items/${itemId}/play`);
}

export function reportProgress(itemId: string, report: LmsProgressReport): Promise<LmsProgressResult> {
  return lmsRequest<LmsProgressResult>(`/api/v1/me/lms/items/${itemId}/progress`, { method: "POST", body: report });
}

export function useMarkDone(itemId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (done: boolean) => reportProgress(itemId, { done }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.all }),
  });
}

export function useLmsQuestions(itemId: string, enabled: boolean) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.questions(itemId), viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsQuestionList>(`/api/v1/me/lms/items/${itemId}/questions`),
  });
}

export function useAskQuestion(itemId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => lmsRequest<null>(`/api/v1/me/lms/items/${itemId}/questions`, { method: "POST", body: { body } }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.questions(itemId) }),
  });
}

export function useDeleteQuestion(itemId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) => lmsRequest<null>(`/api/v1/me/lms/questions/${questionId}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.questions(itemId) }),
  });
}

export function useWriteReview(courseId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { rating: number; comment: string | null }) =>
      lmsRequest<null>(`/api/v1/me/lms/courses/${courseId}/review`, { method: "POST", body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.all }),
  });
}

export function useCourseFavourite(courseId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (on: boolean) => lmsRequest<null>(`/api/v1/me/favourites/courses/${courseId}`, { method: on ? "PUT" : "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.all }),
  });
}

export function useStartOrder() {
  return useMutation({
    mutationFn: (request: LmsOrderRequest) => lmsRequest<LmsOrderStarted>("/api/v1/lms/orders", { method: "POST", body: request }),
  });
}

export function useEnrolFree(courseId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => lmsRequest<null>(`/api/v1/lms/courses/${courseId}/enrol`, { method: "POST" }),
    onSuccess: () => client.invalidateQueries({ queryKey: lmsKeys.all }),
  });
}

export function useLmsOrder(tranId: string) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.order(tranId), viewer.id],
    enabled: Boolean(tranId) && viewer.ready,
    queryFn: () => lmsRequest<LmsOrderResult>(`/api/v1/lms/orders/${tranId}`),
  });
}

export function useMyLmsPayments(enabled = true) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.payments, viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsPayment[]>("/api/v1/me/lms/payments"),
  });
}

/** Course packages on show. `category` takes its subcategories too; `course` keeps the packages holding that course. */
export function useLmsPackages(filter: { category?: string | null; course?: string | null } = {}, enabled = true) {
  const params = new URLSearchParams();
  if (filter.category) params.set("category", filter.category);
  if (filter.course) params.set("course", filter.course);
  const query = params.toString();
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.packages(filter.category ?? null, filter.course ?? null), viewer.id],
    enabled: enabled && viewer.ready,
    queryFn: () => lmsRequest<LmsPackage[]>(`/api/v1/lms/packages${query ? `?${query}` : ""}`),
  });
}

export function useLmsPackage(id: string) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.pack(id), viewer.id],
    enabled: Boolean(id) && viewer.ready,
    queryFn: () => lmsRequest<LmsPackage>(`/api/v1/lms/packages/${id}`),
  });
}

export function useStartPackageOrder() {
  return useMutation({
    mutationFn: (request: { packageId: string; phone?: string }) =>
      lmsRequest<LmsOrderStarted>("/api/v1/lms/package-orders", { method: "POST", body: request }),
  });
}

export function useLmsPackageOrder(tranId: string) {
  const viewer = useViewer();
  return useQuery({
    queryKey: [...lmsKeys.packageOrder(tranId), viewer.id],
    enabled: Boolean(tranId) && viewer.ready,
    queryFn: () => lmsRequest<LmsPackageOrderResult>(`/api/v1/lms/package-orders/${tranId}`),
  });
}
