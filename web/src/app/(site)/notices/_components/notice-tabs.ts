import type { Notice, NoticeGroup } from "@/lib/api/exam/notices";

/** A tab: All (every notice, newest first) or one group. */
export type NoticeTab = NoticeGroup | "ALL";

/** Every tab, in the order they show. All comes first (N1, Phase 4 A8). */
export const NOTICE_TABS: readonly NoticeTab[] = ["ALL", "RESULTS", "EXAMS", "COURSES", "OFFLINE", "BOOKS", "ANNOUNCEMENTS"];

/**
 * The tabs this student sees: All, the areas the API says they have business with, any area with something unread, and the
 * tab the URL already names, so a link into a tab never lands on a missing one.
 */
export function visibleNoticeTabs(
  areas: readonly NoticeGroup[] | undefined,
  unread: Partial<Record<NoticeGroup, number>> | undefined,
  current: NoticeTab,
): NoticeTab[] {
  return NOTICE_TABS.filter(
    (tab) => tab === "ALL" || tab === current || areas?.includes(tab) || (unread?.[tab] ?? 0) > 0,
  );
}

/** The `tab` query value, or null when it is absent or not one of the tabs. */
export function parseNoticeTab(value: string | null | undefined): NoticeTab | null {
  return NOTICE_TABS.find((tab) => tab === value) ?? null;
}

/** The group the API is asked for: null on All, which asks for every notice. */
export function groupFilter(tab: NoticeTab): NoticeGroup | null {
  return tab === "ALL" ? null : tab;
}

/** The group a row belongs to: its own on the All tab, the tab's otherwise. */
export function rowGroup(notice: Pick<Notice, "group">, tab: NoticeTab): NoticeGroup {
  return tab === "ALL" ? (notice.group ?? "EXAMS") : tab;
}

/** The tab a visit opens on when the URL names none: always All, whatever is unread. */
export function defaultNoticeTab(): NoticeTab {
  return "ALL";
}

/** The coloured edge of a card: results in the success colour, announcements muted, every other area in the accent. */
export function tabEdgeClass(tab: NoticeGroup): string {
  if (tab === "RESULTS") return "border-l-ok";
  if (tab === "ANNOUNCEMENTS") return "border-l-muted";
  return "border-l-accent";
}

/** The payment history for a notice's exam, or for every payment when the notice names no exam (Phase 4, S4.6). */
export function paymentHref(notice: Pick<Notice, "exam">): string {
  return notice.exam ? `/account/payments?examId=${notice.exam.id}` : "/account/payments";
}
