"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useRole } from "@/lib/auth/guards";
import { categoryName, useStaffBlogCategories, useStaffBlogPosts, type BlogStatus, type StaffBlogPost } from "@/lib/api/content/blog";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Pill, type PillTone } from "@/components/ui/pill";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, type Column } from "@/components/ui/table";
import { ErrorState } from "@/components/ui/error-state";
import { postDate } from "@/components/content/blog/blog-links";
import { BlogCategoriesDialog } from "@/components/content/blog/blog-categories-dialog";

const STATUS_TONE: Record<BlogStatus, PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

/** The blog's list in the staff area: every post with its type, status, likes and date. A row opens the post. */
export function BlogStaffList() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const role = useRole();
  const [kind, setKind] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [managing, setManaging] = useState(false);
  const categories = useStaffBlogCategories();
  const posts = useStaffBlogPosts(kind === "ALL" ? "" : kind, status === "ALL" ? "" : status);

  const columns: Column<StaffBlogPost>[] = [
    {
      key: "title",
      header: t("blog.staff.colTitle"),
      cell: (post) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold">{post.title}</span>
          {post.pinned ? <Pill tone="accent">{t("blog.pinned")}</Pill> : null}
        </span>
      ),
    },
    {
      key: "kind",
      header: t("blog.staff.colType"),
      width: "w-32",
      cell: (post) => (post.kind === "VIDEO" ? t("blog.video") : t("blog.article")),
    },
    {
      key: "category",
      header: t("blog.staff.colCategory"),
      width: "w-40",
      cell: (post) => {
        const category = (categories.data ?? []).find((item) => item.id === post.categoryId);
        return category ? categoryName(category, locale) : <span className="text-muted">—</span>;
      },
    },
    {
      key: "status",
      header: t("blog.staff.colStatus"),
      width: "w-36",
      cell: (post) => <Pill tone={STATUS_TONE[post.status]}>{statusLabel(post.status)}</Pill>,
    },
    {
      key: "likes",
      header: t("blog.staff.colLikes"),
      width: "w-24",
      align: "end",
      cell: (post) => <span className="tabular-nums">{formatNumber(post.likeCount, locale)}</span>,
    },
    {
      key: "comments",
      header: t("blog.comments.colComments"),
      width: "w-28",
      align: "end",
      cell: (post) => <span className="tabular-nums">{formatNumber(post.commentCount, locale)}</span>,
    },
    {
      key: "date",
      header: t("blog.staff.colDate"),
      width: "w-44",
      nowrap: true,
      cell: (post) => postDate(post.publishedAt ?? post.updatedAt, locale),
    },
  ];

  function statusLabel(value: BlogStatus): string {
    return value === "PUBLISHED" ? t("blog.staff.statusPublished") : value === "HIDDEN" ? t("blog.staff.statusHidden") : t("blog.staff.statusDraft");
  }

  const isMaster = role.isMasterAdmin;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("blog.staff.title")}
        breadcrumbs={[{ label: t("common.nav.dashboard"), href: "/staff" }, { label: t("blog.staff.title") }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setManaging(true)}>
              {t("blog.staff.manageCategories")}
            </Button>
            <Button href="/staff/blog/comments" variant="ghost">
              {t("blog.comments.staffLink")}
            </Button>
            <Button href="/staff/blog/new?kind=VIDEO" variant="secondary">
              {t("blog.staff.newVideo")}
            </Button>
            <Button href="/staff/blog/new?kind=ARTICLE">{t("blog.staff.newArticle")}</Button>
          </div>
        }
      />
      <p className="text-body text-muted">{t("blog.staff.lead")}</p>
      {!isMaster ? <p className="rounded-xl border border-border bg-card p-4 text-meta text-muted">{t("blog.staff.masterOnly")}</p> : null}

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SegmentedControl
          ariaLabel={t("blog.kindLabel")}
          value={kind}
          onChange={setKind}
          options={[
            { value: "ALL", label: t("blog.filterAll") },
            { value: "ARTICLE", label: t("blog.filterArticles") },
            { value: "VIDEO", label: t("blog.filterVideos") },
          ]}
        />
        <SegmentedControl
          ariaLabel={t("blog.staff.colStatus")}
          value={status}
          onChange={setStatus}
          options={[
            { value: "ALL", label: t("blog.filterAll") },
            { value: "DRAFT", label: t("blog.staff.statusDraft") },
            { value: "PUBLISHED", label: t("blog.staff.statusPublished") },
            { value: "HIDDEN", label: t("blog.staff.statusHidden") },
          ]}
        />
      </div>

      <BlogCategoriesDialog open={managing} onOpenChange={setManaging} canEdit={isMaster} />

      {posts.isError ? (
        <ErrorState error={posts.error} onRetry={() => void posts.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={posts.data ?? []}
          rowKey={(post) => post.id}
          onRowClick={(post) => router.push(`/staff/blog/${post.id}`)}
          loading={posts.isPending}
          empty={kind === "ALL" && status === "ALL" ? t("blog.staff.empty") : t("blog.staff.emptyFiltered")}
        />
      )}
    </div>
  );
}
