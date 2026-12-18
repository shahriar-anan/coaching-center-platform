"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  useMarkAllStaffNotificationsRead,
  useMarkStaffNotificationRead,
  useStaffNotifications,
  useStaffUnreadCount,
  type StaffNotification,
} from "@/lib/api/exam/staff-notifications";
import { formatDateTime } from "@/lib/format";
import { notificationHref, notificationText } from "./notification-text";

/** The area tabs, in order. `OTHER` has no tab: it shows under All. */
const AREAS = ["INSTALLMENT", "PAY", "OFFLINE", "COURSES", "BOOKSTORE", "ACTIVITY"] as const;
type Area = (typeof AREAS)[number];
type Tab = "UNREAD" | "ALL" | "NEEDS_ACTION" | Area;

/**
 * The staff notification list: All, Unread, Needs action (tasks nobody has finished), a tab for each area the person has
 * something in, "Mark all read", and one row per notification. Opening a row marks it read and goes to its page.
 */
export function NotificationsPage() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("ALL");
  const [page, setPage] = useState(0);
  const unreadOnly = tab === "UNREAD";
  const openOnly = tab === "NEEDS_ACTION";
  const area = AREAS.find((value) => value === tab);
  const list = useStaffNotifications(page, unreadOnly, area, openOnly);
  const unread = useStaffUnreadCount(true);
  const markOne = useMarkStaffNotificationRead();
  const markAll = useMarkAllStaffNotificationsRead();
  const unreadCount = unread.data?.count ?? 0;
  const openCount = unread.data?.needsAction ?? 0;
  const areas = AREAS.filter((value) => value === tab || unread.data?.tabs?.includes(value));

  function chooseTab(next: string) {
    setTab(next as Tab);
    setPage(0);
  }

  function markEverything() {
    markAll.mutate(undefined, {
      onSuccess: () => toast({ title: t("staffNotifications.markedAll"), tone: "ok" }),
      onError: () => toast({ title: t("staffNotifications.markAllFailed"), tone: "danger" }),
    });
  }

  return (
    <div className="grid gap-5">
      <PageHeader
        title={t("staffNotifications.title")}
        actions={
          <Button variant="secondary" onClick={markEverything} disabled={unreadCount === 0 || markAll.isPending}>
            {t("staffNotifications.markAll")}
          </Button>
        }
      />

      <Tabs
        ariaLabel={t("staffNotifications.tabs.label")}
        value={tab}
        onChange={chooseTab}
        variant="pill"
        wrap
        tabs={[
          { value: "ALL", label: t("staffNotifications.tabs.ALL") },
          { value: "UNREAD", label: t("staffNotifications.tabs.UNREAD"), badge: unreadCount || undefined },
          { value: "NEEDS_ACTION", label: t("staffNotifications.tabs.NEEDS_ACTION"), badge: openCount || undefined },
          ...areas.map((value) => ({
            value,
            label: t(`staffNotifications.tabs.${value}`),
            badge: unread.data?.byGroup?.[value] || undefined,
          })),
        ]}
      />

      {list.isError ? (
        <ErrorState onRetry={() => void list.refetch()} error={list.error} />
      ) : !list.data ? (
        <Skeleton variant="rows" count={4} />
      ) : list.data.content.length === 0 ? (
        unreadOnly ? (
          <EmptyState title={t("staffNotifications.emptyUnread")} body={t("staffNotifications.emptyUnreadBody")} />
        ) : openOnly ? (
          <EmptyState title={t("staffNotifications.emptyOpen")} body={t("staffNotifications.emptyOpenBody")} />
        ) : (
          <EmptyState title={t("staffNotifications.empty")} body={t("staffNotifications.emptyBody")} />
        )
      ) : (
        <>
          <ul className="grid gap-3" aria-label={t("staffNotifications.title")}>
            {list.data.content.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  onOpen={() => {
                    if (!notification.readAt) {
                      markOne.mutate(notification.id);
                    }
                  }}
                />
              </li>
            ))}
          </ul>
          <Pagination page={list.data.page} totalPages={list.data.totalPages} onPage={setPage} />
        </>
      )}
    </div>
  );
}

/** One notification: its text, its time, and an unread dot. The whole row opens its page. */
function NotificationRow({ notification, onOpen }: { notification: StaffNotification; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const isUnread = !notification.readAt;
  const text = notificationText(notification, t, locale);
  return (
    <Link
      href={notificationHref(notification.link)}
      onClick={onOpen}
      className={cn(
        "flex min-h-14 items-start gap-3 rounded-card border border-border bg-card p-4 transition-colors hover:bg-text/[0.06]",
        isUnread && "border-accent/40",
      )}
    >
      <span aria-hidden="true" className={cn("mt-2 size-2 shrink-0 rounded-full", isUnread ? "bg-accent" : "bg-transparent")} />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="text-body text-text">
          {isUnread ? <span className="sr-only">{t("staffNotifications.unreadDot")}: </span> : null}
          {text}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <time dateTime={notification.createdAt} className="text-meta text-muted">
            {formatDateTime(notification.createdAt, locale)}
          </time>
          {notification.needsAction ? (
            <span className="text-meta font-semibold text-accent">{t("staffNotifications.tabs.NEEDS_ACTION")}</span>
          ) : null}
        </span>
      </span>
    </Link>
  );
}
