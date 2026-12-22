"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { RowMenu, type RowMenuItem } from "@/components/ui/row-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useRole } from "@/lib/auth/guards";
import {
  storyText,
  useDeleteStory,
  useReorderStories,
  useStaffSuccessStories,
  useStoryVisibility,
  type StaffStory,
} from "@/lib/api/content/success-stories";
import { StoryPhoto, yearText } from "@/components/content/stories/story-parts";
import { useStaffPhotoUrl } from "@/components/staff/site/story-staff-photo";

type Filter = "all" | "published" | "hidden";

function RowPhoto({ story }: { story: StaffStory }) {
  const src = useStaffPhotoUrl(story.thumbUrl);
  return <StoryPhoto story={story} size={48} src={story.thumbUrl ? src : null} />;
}

/**
 * The staff list of success stories (23 Dec 2026), in the order the site shows them. Rows move up and down with two buttons (no
 * drag, so the keyboard and phones work). Publishing from here needs the consent already given; the first publish is in the
 * editor, where the consent tick is. Only the Master Admin deletes.
 */
export function SuccessStoriesList() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const role = useRole();
  const query = useStaffSuccessStories();
  const reorder = useReorderStories();
  const visibility = useStoryVisibility();
  const remove = useDeleteStory();
  const [filter, setFilter] = useState<Filter>("all");
  const [pendingDelete, setPendingDelete] = useState<StaffStory | null>(null);
  const stories = useMemo(() => query.data ?? [], [query.data]);
  const shown = stories.filter((story) => (filter === "all" ? true : filter === "published" ? story.published : !story.published));
  const busy = reorder.isPending;

  const move = (story: StaffStory, step: number) => {
    const ids = stories.map((item) => item.id);
    const from = ids.indexOf(story.id);
    const to = from + step;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    reorder.mutate(ids, {
      onSuccess: () => toast({ title: t("successStories.staff.orderSaved"), tone: "ok" }),
      onError: () => toast({ title: t("staffAdmin.errors.generic"), tone: "danger" }),
    });
  };

  const setVisible = (story: StaffStory, publish: boolean) => {
    visibility.mutate(
      { id: story.id, action: publish ? "publish" : "hide" },
      {
        onSuccess: () => toast({ title: t(publish ? "successStories.staff.publishedToast" : "successStories.staff.hiddenToast"), tone: "ok" }),
        onError: () => toast({ title: t("staffAdmin.errors.generic"), tone: "danger" }),
      },
    );
  };

  const counts = {
    all: stories.length,
    published: stories.filter((story) => story.published).length,
    hidden: stories.filter((story) => !story.published).length,
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("successStories.staff.title")}
        breadcrumbs={[{ label: t("common.nav.dashboard"), href: "/staff" }, { label: t("successStories.staff.title") }]}
        actions={<Button href="/staff/success-stories/new">{t("successStories.staff.add")}</Button>}
      />
      <p className="text-body text-muted">{t("successStories.staff.intro")}</p>
      {!role.isMasterAdmin ? <p className="rounded-xl border border-border bg-card p-4 text-meta text-muted">{t("successStories.staff.deleteMasterOnly")}</p> : null}

      {query.isPending ? (
        <Skeleton variant="rows" count={4} />
      ) : query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} error={query.error} />
      ) : stories.length === 0 ? (
        <EmptyState
          title={t("successStories.staff.empty")}
          body={t("successStories.staff.emptyBody")}
          action={<Button href="/staff/success-stories/new">{t("successStories.staff.add")}</Button>}
        />
      ) : (
        <>
          <div role="group" aria-label={t("successStories.filter.label")} className="flex flex-wrap gap-2">
            {(["all", "published", "hidden"] as const).map((value) => {
              const on = value === filter;
              const label = t(value === "all" ? "successStories.staff.filterAll" : value === "published" ? "successStories.staff.filterPublished" : "successStories.staff.filterHidden");
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setFilter(value)}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 rounded-full border px-5 text-label font-semibold",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    fx.transition,
                    on ? "border-action bg-action text-on-action" : "border-border bg-card text-text hover:border-accent",
                  )}
                >
                  {label}
                  <span className="tabular-nums opacity-80">{formatNumber(counts[value], locale)}</span>
                </button>
              );
            })}
          </div>

          {shown.length === 0 ? (
            <p className="text-body text-muted">{t("successStories.staff.emptyFilter")}</p>
          ) : (
            <ul className="grid gap-3">
              {shown.map((story) => {
                const at = stories.findIndex((item) => item.id === story.id);
                const name = storyText(story, "name", locale);
                const exam = storyText(story, "exam", locale);
                const items: RowMenuItem[] = [
                  { label: t("successStories.staff.edit"), href: `/staff/success-stories/${story.id}` },
                  story.published
                    ? { label: t("successStories.staff.hide"), onClick: () => setVisible(story, false) }
                    : story.photoUrl && story.consentAt
                      ? { label: t("successStories.staff.publish"), onClick: () => setVisible(story, true) }
                      : { label: t("successStories.staff.publish"), href: `/staff/success-stories/${story.id}` },
                ];
                if (role.isMasterAdmin) items.push({ label: t("successStories.staff.delete"), tone: "danger", onClick: () => setPendingDelete(story) });
                return (
                  <li key={story.id} className="flex items-center gap-3 rounded-card border border-border bg-card p-3 sm:gap-4 sm:p-4">
                    <RowPhoto story={story} />
                    <Link href={`/staff/success-stories/${story.id}`} prefetch={false} className="grid min-w-0 flex-1 gap-1 hover:underline">
                      <span className="line-clamp-1 pb-px font-bold">{name}</span>
                      <span className="line-clamp-1 pb-px text-meta text-muted">
                        {[storyText(story, "title", locale), exam, story.resultYear ? yearText(story.resultYear, locale) : ""].filter(Boolean).join(" · ")}
                      </span>
                    </Link>
                    <div className="hidden flex-wrap items-center gap-2 sm:flex">
                      <Pill tone={story.published ? "ok" : "muted"}>{story.published ? t("successStories.staff.published") : t("successStories.staff.hidden")}</Pill>
                      {!story.photoUrl ? <Pill tone="warn">{t("successStories.staff.noPhoto")}</Pill> : null}
                    </div>
                    <div className="flex shrink-0 items-center">
                      <IconButton label={t("successStories.staff.moveUp")} icon={<ArrowUp className="size-4" />} disabled={busy || at <= 0} onClick={() => move(story, -1)} />
                      <IconButton label={t("successStories.staff.moveDown")} icon={<ArrowDown className="size-4" />} disabled={busy || at >= stories.length - 1} onClick={() => move(story, 1)} />
                      <RowMenu items={items} label={t("successStories.staff.actions", { name })} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t("successStories.staff.deleteTitle")}
        body={t("successStories.staff.deleteBody", { name: pendingDelete ? storyText(pendingDelete, "name", locale) : "" })}
        confirmLabel={t("successStories.staff.delete")}
        tone="danger"
        onConfirm={async () => {
          if (!pendingDelete) return;
          try {
            await remove.mutateAsync(pendingDelete.id);
            toast({ title: t("successStories.staff.deleted"), tone: "ok" });
          } catch {
            toast({ title: t("staffAdmin.errors.generic"), tone: "danger" });
          }
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
