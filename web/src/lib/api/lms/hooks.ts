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
  LmsPayment,
  LmsPlay,
  LmsProgressReport,
  LmsProgressResult,
  LmsQuestionList,
  LmsReview,
} from "@/lib/api/lms/types";

/** Every course query starts with "lms", so one invalidation refreshes them all (after a payment, or a preview switch). */
export const lmsKeys = {
  all: ["lms"] as const,
  categories: ["lms", "categories"] as const,
  courses: (category: string | null, q: string) => ["lms", "courses", category, q] as const,
  course: (id: string) => ["lms", "course", id] as const,
  reviews: (id: string) => ["lms", "reviews", id] as const,
  mine: ["lms", "mine"] as const,
  item: (id: string) => ["lms", "item", id] as const,
  questions: (id: string) => ["lms", "questions", id] as const,
  order: (tran: string) => ["lms", "order", tran] as const,
  payments: ["lms", "payments"] as const,
};

/** Refreshes every course query. */
export function useLmsRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: lmsKeys.all });
}

export function useLmsCategories() {
  return useQuery({
    queryKey: lmsKeys.categories,
    queryFn: () => lmsRequest<LmsCategory[]>("/api/v1/lms/categories"),
    staleTime: 60_000,
  });
}

export function useLmsCourses(category: string | null, q: string) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (q.trim()) params.set("q", q.trim());
  const query = params.toString();
  return useQuery({
    queryKey: lmsKeys.courses(category, q.trim()),
    queryFn: () => lmsRequest<LmsCourseCard[]>(`/api/v1/lms/courses${query ? `?${query}` : ""}`),
    staleTime: 30_000,
  });
}

export function useLmsCourse(id: string) {
  return useQuery({
    queryKey: lmsKeys.course(id),
    queryFn: () => lmsRequest<LmsCourseDetail>(`/api/v1/lms/courses/${id}`),
  });
}

export function useLmsReviews(id: string, enabled = true) {
  return useQuery({
    queryKey: lmsKeys.reviews(id),
    enabled,
    queryFn: () => lmsRequest<LmsReview[]>(`/api/v1/lms/courses/${id}/reviews`),
  });
}

export function useMyLmsCourses(enabled = true) {
  return useQuery({
    queryKey: lmsKeys.mine,
    enabled,
    queryFn: () => lmsRequest<LmsMyCourse[]>("/api/v1/me/lms/courses"),
  });
}

export function useLmsItem(id: string) {
  return useQuery({
    queryKey: lmsKeys.item(id),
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
  return useQuery({
    queryKey: lmsKeys.questions(itemId),
    enabled,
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

export function useLmsOrder(tranId: string, simulate: string | null) {
  return useQuery({
    queryKey: lmsKeys.order(tranId),
    enabled: Boolean(tranId),
    queryFn: () => lmsRequest<LmsOrderResult>(`/api/v1/lms/orders/${tranId}${simulate ? `?simulate=${simulate}` : ""}`),
  });
}

export function useMyLmsPayments(enabled = true) {
  return useQuery({
    queryKey: lmsKeys.payments,
    enabled,
    queryFn: () => lmsRequest<LmsPayment[]>("/api/v1/me/lms/payments"),
  });
}
