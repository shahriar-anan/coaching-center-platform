"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFile, apiRequest } from "@/lib/api/client";
import type { ExamType, OrderKind, OrderStatus, PageResponse } from "@/lib/api/exam/types";
import { serverNow } from "@/lib/time/clock";

/*
 * Staff operations: payments (read only), the audit log, the staff leaderboard,
 * and the staff account. Owned by WS6b. Query keys start with "staffOps".
 */

/** One row of `GET /api/v1/live-exam-orders`. The API sends the status words as stored. */
export type StaffOrderRow = {
  orderId: string;
  tranId: string;
  status: OrderStatus;
  amount: number;
  currency: string;
  scope: OrderKind;
  moduleId: string;
  moduleTitleEn: string;
  moduleTitleBn: string;
  examId: string | null;
  examTitleEn: string | null;
  examTitleBn: string | null;
  /** From the SSLCommerz validation, for example `BKASH-BKash`. Null before payment. */
  paymentChannel: string | null;
  /** SSLCommerz's risk flag: "1" is risky, "0" is not. Null before payment and for older payments. */
  riskLevel: string | null;
  valId: string | null;
  accessGranted: boolean;
  studentId: string;
  studentName: string | null;
  studentPhone: string;
  studentEmail: string;
  studentCode: string | null;
  createdAt: string;
  /** ISO UTC, set once the order is paid (P2). */
  paidAt: string | null;
  /** The receipt number of a paid order (P4). */
  receiptNo: string | null;
  updatedAt: string;
  /** The refund the Master Admin recorded (plan 5.2), or null. The status stays SUCCEEDED after a refund. */
  refund: StaffRefund | null;
};

/** A refund recorded by hand in the SSLCommerz merchant panel. `by` is the recording Master Admin's email. */
export type StaffRefund = {
  amount: number;
  at: string;
  by: string | null;
  reason: string;
  reference: string | null;
  accessRevoked: boolean;
};

export type StaffPaymentFilters = {
  page: number;
  size: number;
  q: string;
  tranId: string;
  status: string;
};

/** Builds a query string, leaving out empty values, so the URL stays short. */
export function queryString(params: Record<string, string | number | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === "") {
      continue;
    }
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export function useStaffPayments(filters: StaffPaymentFilters) {
  return useQuery({
    queryKey: ["staffOps", "payments", filters],
    queryFn: ({ signal }) =>
      apiRequest<PageResponse<StaffOrderRow>>(
        `/api/v1/live-exam-orders${queryString({
          page: filters.page,
          size: filters.size,
          q: filters.q,
          tranId: filters.tranId,
          status: filters.status,
        })}`,
        { signal },
      ),
    staleTime: 0,
  });
}

/**
 * One payment, found by its transaction id. The API has no single-order read for
 * staff, so this reads the list filtered by `tranId`.
 */
export function useStaffPaymentDetail(tranId: string) {
  return useQuery({
    queryKey: ["staffOps", "payment", tranId],
    queryFn: async ({ signal }) => {
      const page = await apiRequest<PageResponse<StaffOrderRow>>(
        `/api/v1/live-exam-orders${queryString({ tranId, size: 1 })}`,
        { signal },
      );
      return page.content.find((row) => row.tranId === tranId) ?? null;
    },
    enabled: tranId.length > 0,
    staleTime: 0,
  });
}

/**
 * The numbers on the payments strip. `todayCount` counts orders created today (Dhaka day). `todayTotal` is the gross
 * amount of those paid orders; `todayRefunded` is what was refunded on them, and `todayNet` is the difference (plan 5.3).
 */
export type PaymentsStrip = {
  todayCount: number;
  todayTotal: number;
  todayRefunded: number;
  todayNet: number;
  pendingCount: number;
};

/** The Dhaka day's start, in milliseconds. The day is the staff's day, not the browser's. */
function dhakaDayStart(now: number): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date(now));
  return new Date(`${day}T00:00:00+06:00`).getTime();
}

/**
 * Walks the successful orders newest first, one page at a time, and stops at the first
 * order from before today. The list is ordered by creation time, so no earlier page can
 * hold a row from today after it.
 */
async function todaysPaid(signal: AbortSignal): Promise<{ count: number; total: number; refunded: number }> {
  const start = dhakaDayStart(serverNow());
  let count = 0;
  let total = 0;
  let refunded = 0;
  for (let page = 0; ; page += 1) {
    const body = await apiRequest<PageResponse<StaffOrderRow>>(
      `/api/v1/live-exam-orders${queryString({ status: "SUCCEEDED", page, size: 100 })}`,
      { signal },
    );
    for (const row of body.content) {
      if (new Date(row.createdAt).getTime() < start) {
        return { count, total, refunded };
      }
      count += 1;
      total += row.amount;
      refunded += row.refund?.amount ?? 0;
    }
    if (body.content.length === 0 || page + 1 >= body.totalPages) {
      return { count, total, refunded };
    }
  }
}

/** Today's paid orders and the pending count. Cached for 60 seconds; a failure is shown on the strip only. */
export function usePaymentsStrip() {
  return useQuery({
    queryKey: ["staffOps", "paymentsStrip"],
    queryFn: async ({ signal }) => {
      const [pending, today] = await Promise.all([
        apiRequest<PageResponse<StaffOrderRow>>(
          `/api/v1/live-exam-orders${queryString({ status: "INITIATED", page: 0, size: 1 })}`,
          { signal },
        ),
        todaysPaid(signal),
      ]);
      const strip: PaymentsStrip = {
        todayCount: today.count,
        todayTotal: today.total,
        todayRefunded: today.refunded,
        todayNet: today.total - today.refunded,
        pendingCount: pending.totalElements,
      };
      return strip;
    },
    staleTime: 60_000,
  });
}

/** What the Master Admin records for a refund already made in the SSLCommerz merchant panel (plan 5.3). */
export type RecordRefundInput = {
  orderId: string;
  amount: number;
  reason: string;
  reference: string;
  revokeAccess: boolean;
};

/**
 * Records a refund (Master Admin only). The site never calls SSLCommerz's refund API: the money is refunded by hand in the
 * merchant panel, and this only writes the record. Every payments query is refreshed after it.
 */
export function useRecordRefund() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RecordRefundInput) =>
      apiRequest<unknown>(`/api/v1/live-exam-orders/${input.orderId}/refund`, {
        method: "POST",
        body: {
          amount: input.amount,
          reason: input.reason.trim(),
          reference: input.reference.trim() || null,
          revokeAccess: input.revokeAccess,
        },
      }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["staffOps"] }),
        queryClient.invalidateQueries({ queryKey: ["staffAdmin", "orders"] }),
        queryClient.invalidateQueries({ queryKey: ["staffHome"] }),
      ]),
  });
}

/** One row of `GET /api/v1/audit-log`. */
export type AuditRow = {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ip: string | null;
  createdAt: string;
};

export function useAuditLog(page: number) {
  return useQuery({
    queryKey: ["staffOps", "audit", page],
    queryFn: ({ signal }) =>
      apiRequest<PageResponse<AuditRow>>(`/api/v1/audit-log${queryString({ page, size: 20 })}`, { signal }),
    staleTime: 0,
  });
}

/**
 * One row of `GET /api/v1/live-exams/{id}/leaderboard`. Ranks are shared on a tie. `maximum` is the attempt's own full
 * marks; `percent` is the score as a percent of it (2 decimals), or `null` when that maximum is 0.
 */
export type LeaderboardRow = {
  name: string;
  rank: number;
  score: number;
  maximum: number;
  percent: number | null;
  passed: boolean;
};

export type LeaderboardResponse = { rows: LeaderboardRow[] };

/** The staff read of an exam, for the leaderboard header and its empty state. */
export type StaffExamView = {
  id: string;
  moduleId: string;
  examType: ExamType;
  titleEn: string;
  titleBn: string;
  /** ISO UTC, or null when the date is not announced. */
  liveAt: string | null;
  endAt: string | null;
  status: string;
};

export function useStaffExam(examId: string) {
  return useQuery({
    queryKey: ["staffOps", "exam", examId],
    queryFn: ({ signal }) => apiRequest<StaffExamView>(`/api/v1/live-exams/${examId}`, { signal }),
    staleTime: 60_000,
  });
}

export function useLeaderboard(examId: string) {
  return useQuery({
    queryKey: ["staffOps", "leaderboard", examId],
    queryFn: ({ signal }) =>
      apiRequest<LeaderboardResponse>(`/api/v1/live-exams/${examId}/leaderboard`, { signal }),
    staleTime: 0,
  });
}

/** The board as a CSV file, the same rows as the page (Master Admin and System Admin only). The server names the file. */
export async function downloadLeaderboardCsv(examId: string): Promise<void> {
  const { blob, fileName } = await apiFile(`/api/v1/live-exams/${examId}/leaderboard.csv`);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName ?? "leaderboard.csv";
  link.click();
  URL.revokeObjectURL(url);
}

/*
 * Admin result lists (Master Admin and System Admin only). One view of the exam's results, as JSON for the page and as CSV or PDF
 * for the download. The rows are the same in all three.
 */
export const RESULT_EXPORT_VIEWS = ["live", "retaken", "passed", "failed"] as const;
export type ResultExportView = (typeof RESULT_EXPORT_VIEWS)[number];
export type ResultExportTag = "PASS" | "FAIL" | "AWAITING" | "IN_PROGRESS";

/** One row of `GET /api/v1/live-exams/{id}/results-export`. `rank` is set only in the live view; `score` and `percent` are null until a result is final. */
export type ResultExportRow = {
  participantId: string;
  rank: number | null;
  name: string;
  studentCode: string;
  attemptKind: "LIVE" | "ARCHIVED" | "RETAKE" | "PRACTICE" | string;
  attemptNo: number;
  status: string;
  tag: ResultExportTag;
  score: number | null;
  maximum: number;
  percent: number | null;
  /** ISO UTC, or null when the attempt was not submitted. */
  submittedAt: string | null;
  liveScore: number | null;
  liveMaximum: number | null;
  liveTag: ResultExportTag | null;
};

export type ResultExportResponse = {
  examId: string;
  titleEn: string;
  titleBn: string;
  examType: ExamType;
  view: ResultExportView;
  generatedAt: string;
  rows: ResultExportRow[];
};

export function isResultExportView(value: string): value is ResultExportView {
  return (RESULT_EXPORT_VIEWS as readonly string[]).includes(value);
}

export function useResultExport(examId: string, view: ResultExportView) {
  return useQuery({
    queryKey: ["staffOps", "resultExport", examId, view],
    queryFn: ({ signal }) =>
      apiRequest<ResultExportResponse>(
        `/api/v1/live-exams/${examId}/results-export?view=${encodeURIComponent(view)}`,
        { signal },
      ),
    staleTime: 0,
  });
}

/** One view as a file, the same rows as the page. The server names the file; the fallback is used only if it does not. */
export async function downloadResultExport(examId: string, view: ResultExportView, format: "csv" | "pdf"): Promise<void> {
  const { blob, fileName } = await apiFile(
    `/api/v1/live-exams/${examId}/results-export.${format}?view=${encodeURIComponent(view)}`,
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName ?? `${view}.${format}`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Account calls. A changed phone returns `MeView`; the session is refreshed by the caller. */
export function useChangePhone() {
  return useMutation({
    mutationFn: (body: { currentPassword: string; phone: string }) =>
      apiRequest<unknown>("/api/v1/auth/change-phone", { method: "POST", body }),
  });
}

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (body: { code: string }) =>
      apiRequest<void>("/api/v1/auth/verify-email", { method: "POST", body }),
  });
}

export function useResendEmailVerification() {
  return useMutation({
    mutationFn: (body: { email: string }) =>
      apiRequest<{ message: string }>("/api/v1/auth/verify-email/resend", { method: "POST", body }),
  });
}
