"use client";

import type { ReactElement } from "react";
import { announcementText } from "@/app/(site)/notices/_components/announcement";
import { noticeHref, noticeKindLabelKey } from "@/app/(site)/notices/_components/notice-kind";
import { BellPopover, PreviewList, PREVIEW_SIZE } from "@/components/ui/bell-popover";
import { useLocale, type Locale } from "@/i18n/locale-context";
import { useMarkNoticeRead, useNotices, useUnreadCount, type Notice } from "@/lib/api/exam/notices";
import { formatNumber, pickTitle } from "@/lib/format";

/**
 * The header bell for signed-in students. The count comes from the unread endpoint; the bell opens a preview of the latest
 * notices with a link to the full page. It renders without a count until that is known, so the header never shifts.
 */
export function NoticeBell(): ReactElement | null {
  const { t, locale } = useLocale();
  const { data } = useUnreadCount();
  const count = data?.count ?? 0;
  const label =
    count > 0
      ? `${t("common.nav.notices")}, ${t("notices.unreadCount", { count: formatNumber(count, locale) })}`
      : t("common.nav.notices");

  return (
    <BellPopover label={label} title={t("common.nav.notices")} count={count} href="/notices" seeAll={t("notices.seeAll")}>
      {(close) => <Preview close={close} />}
    </BellPopover>
  );
}

/** What a notice is about, in the reader's language: the exam, course, book or announcement title, or empty. */
function subject(notice: Notice, locale: Locale): string {
  if (notice.kind === "ANNOUNCEMENT") return announcementText(notice.announcement, locale).title;
  if (notice.exam) return pickTitle(notice.exam, locale);
  if (notice.course) return pickTitle(notice.course, locale);
  return notice.shop?.bookTitle ?? notice.shop?.orderNo ?? "";
}

function Preview({ close }: { close: () => void }) {
  const { t, locale } = useLocale();
  const list = useNotices(0);
  const markOne = useMarkNoticeRead();
  const rows = (list.data?.content ?? []).slice(0, PREVIEW_SIZE).map((notice) => {
    const kind = t(noticeKindLabelKey(notice.kind));
    const title = subject(notice, locale);
    return {
      id: notice.id,
      text: title || kind,
      detail: title ? kind : undefined,
      at: notice.createdAt,
      unread: !notice.readAt,
      unreadLabel: t("notices.unreadDot"),
      href: noticeHref(notice) ?? "/notices?tab=ANNOUNCEMENTS",
      onOpen: () => {
        if (!notice.readAt) markOne.mutate(notice.id);
        close();
      },
    };
  });

  return <PreviewList loading={list.isPending} empty={t("notices.previewEmpty")} rows={rows} />;
}
