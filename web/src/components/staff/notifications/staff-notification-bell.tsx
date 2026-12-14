"use client";

import type { ReactElement } from "react";
import { BellPopover, PreviewList, PREVIEW_SIZE } from "@/components/ui/bell-popover";
import { useLocale } from "@/i18n/locale-context";
import { useMarkStaffNotificationRead, useStaffNotifications, useStaffUnreadCount } from "@/lib/api/exam/staff-notifications";
import { notificationHref, notificationText } from "./notification-text";

/**
 * The staff header's bell: the unread count, and a preview of the latest notifications with a link to the full list. Separate
 * from the student bell. The count is asked for only when `enabled` (a staff member). The bell is shown at once, so the header
 * never shifts.
 */
export function StaffNotificationBell({ enabled }: { enabled: boolean }): ReactElement {
  const { t } = useLocale();
  const { data } = useStaffUnreadCount(enabled);
  const count = data?.count ?? 0;
  const label = count > 0 ? t("staffNotifications.bellCount", { count }) : t("staffNotifications.bell");

  return (
    <BellPopover
      label={label}
      title={t("staffNotifications.title")}
      count={count}
      href="/staff/notifications"
      seeAll={t("staffNotifications.seeAll")}
    >
      {(close) => <Preview enabled={enabled} close={close} />}
    </BellPopover>
  );
}

function Preview({ enabled, close }: { enabled: boolean; close: () => void }) {
  const { t, locale } = useLocale();
  const list = useStaffNotifications(0, false, undefined, false, enabled);
  const markOne = useMarkStaffNotificationRead();
  const rows = (list.data?.content ?? []).slice(0, PREVIEW_SIZE).map((notification) => ({
    id: notification.id,
    text: notificationText(notification, t, locale),
    at: notification.createdAt,
    unread: !notification.readAt,
    unreadLabel: t("staffNotifications.unreadDot"),
    href: notificationHref(notification.link),
    onOpen: () => {
      if (!notification.readAt) markOne.mutate(notification.id);
      close();
    },
  }));

  return <PreviewList loading={enabled && list.isPending} empty={t("staffNotifications.empty")} rows={rows} />;
}
