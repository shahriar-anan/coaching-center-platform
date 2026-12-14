"use client";

import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime } from "@/lib/format";
import { useRole } from "@/lib/auth/guards";
import { useStaffBlogComments, useStaffCommentAction, type CommentStatus, type StaffBlogComment } from "@/lib/api/content/blog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, type Column } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useErrorText } from "@/components/lms/shared/lms-common";

/**
 * Every blog comment for the staff, newest first (13 Dec 2026). Comments show on the post at once; here Master and System Admin
 * hide one (and its replies) or show it again. Deleting a comment is the Master Admin's, as deleting a post is.
 */
export function BlogCommentsStaff() {
  const { t, locale } = useLocale();
  const role = useRole();
  const { toast } = useToast();
  const errorText = useErrorText();
  const [status, setStatus] = useState("ALL");
  const comments = useStaffBlogComments(status === "ALL" ? "" : (status as CommentStatus));
  const action = useStaffCommentAction();
  const [deleting, setDeleting] = useState<StaffBlogComment | null>(null);
  const rows = comments.data?.pages.flatMap((page) => page.items) ?? [];
  const isMaster = role.isMasterAdmin;

  async function toggle(comment: StaffBlogComment) {
    const hide = comment.status === "VISIBLE";
    try {
      await action.mutateAsync({ id: comment.id, action: hide ? "hide" : "show" });
      toast({ title: hide ? t("blog.comments.hidden") : t("blog.comments.shown"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const columns: Column<StaffBlogComment>[] = [
    {
      key: "comment",
      header: t("blog.comments.colComment"),
      cell: (comment) => (
        <div className="grid min-w-0 gap-1">
          {comment.parentId ? (
            <span>
              <Pill tone="muted">{t("blog.comments.isReply")}</Pill>
            </span>
          ) : null}
          <p className="line-clamp-4 whitespace-pre-wrap break-words">{comment.body}</p>
        </div>
      ),
    },
    {
      key: "post",
      header: t("blog.comments.colPost"),
      width: "w-44",
      cell: (comment) => (
        <Link href={`/staff/blog/${comment.postId}`} className="line-clamp-2 font-semibold text-text-accent hover:underline">
          {comment.postTitle}
        </Link>
      ),
    },
    {
      key: "author",
      header: t("blog.comments.colAuthor"),
      width: "w-36",
      cell: (comment) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="break-words">{comment.authorName}</span>
          {comment.authorRole !== "STUDENT" ? <Pill tone="accent">{t("blog.comments.roleStaff")}</Pill> : null}
        </span>
      ),
    },
    {
      key: "status",
      header: t("blog.comments.colStatus"),
      width: "w-28",
      cell: (comment) =>
        comment.status === "HIDDEN" ? (
          <Pill tone="warn">{t("blog.comments.statusHidden")}</Pill>
        ) : (
          <Pill tone="ok">{t("blog.comments.statusVisible")}</Pill>
        ),
    },
    {
      key: "date",
      header: t("blog.comments.colDate"),
      width: "w-44",
      nowrap: true,
      cell: (comment) => formatDateTime(comment.createdAt, locale, { year: "auto" }),
    },
    {
      key: "actions",
      header: <span className="sr-only">{t("blog.comments.hide")}</span>,
      mobileLabel: "",
      width: isMaster ? "w-44" : "w-24",
      align: "end",
      cell: (comment) => (
        <span className="flex justify-end gap-1">
          <Button variant="secondary" size="sm" onClick={() => void toggle(comment)} disabled={action.isPending}>
            {comment.status === "VISIBLE" ? t("blog.comments.hide") : t("blog.comments.show")}
          </Button>
          {isMaster ? (
            <Button variant="ghost" size="sm" onClick={() => setDeleting(comment)} disabled={action.isPending}>
              {t("blog.comments.delete")}
            </Button>
          ) : null}
        </span>
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("blog.comments.staffTitle")}
        breadcrumbs={[
          { label: t("common.nav.dashboard"), href: "/staff" },
          { label: t("blog.staff.title"), href: "/staff/blog" },
          { label: t("blog.comments.staffLink") },
        ]}
      />
      <p className="text-body text-muted">{t("blog.comments.staffLead")}</p>
      {!isMaster ? <p className="rounded-xl border border-border bg-card p-4 text-meta text-muted">{t("blog.comments.deleteMasterOnly")}</p> : null}

      <SegmentedControl
        ariaLabel={t("blog.comments.colStatus")}
        value={status}
        onChange={setStatus}
        options={[
          { value: "ALL", label: t("blog.filterAll") },
          { value: "VISIBLE", label: t("blog.comments.statusVisible") },
          { value: "HIDDEN", label: t("blog.comments.statusHidden") },
        ]}
      />

      {comments.isError ? (
        <ErrorState error={comments.error} onRetry={() => void comments.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(comment) => comment.id}
          loading={comments.isPending}
          empty={status === "ALL" ? t("blog.comments.staffEmpty") : t("blog.comments.staffEmptyFiltered")}
        />
      )}
      {comments.hasNextPage ? (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => void comments.fetchNextPage()} loading={comments.isFetchingNextPage}>
            {t("blog.loadMore")}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t("blog.comments.deleteTitle")}
        body={t("blog.comments.deleteBody")}
        confirmLabel={t("blog.comments.delete")}
        tone="danger"
        onConfirm={async () => {
          if (!deleting) return;
          await action.mutateAsync({ id: deleting.id, action: "delete" });
          toast({ title: t("blog.comments.deleted"), tone: "ok" });
        }}
      />
    </div>
  );
}
