"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime, formatNumber, pickTitle } from "@/lib/format";
import { staffLmsKeys, useCourseAction, useDeleteCourse, useSaveDraft, useStaffCourse } from "@/lib/api/lms/staff";
import type { LmsCourseDraft, LmsStaffCourse } from "@/lib/api/lms/types";
import { useLmsRole, useErrorText } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/errors";
import { DetailsTab } from "./details-tab";
import { ContentTab } from "./content-tab";
import { PricingTab } from "./pricing-tab";
import { PeopleTab } from "./people-tab";
import { StudentsTab } from "./students-tab";
import { QuestionsTab, ReviewsTab, AnnouncementsTab } from "./community-tabs";
import { ChangesTab } from "./changes-tab";

export type EditorTab = "details" | "content" | "pricing" | "people" | "routine" | "students" | "questions" | "reviews" | "announcements" | "changes";

/** The draft the tabs edit. It starts from what the server holds (the staged revision, else the live course) and is saved as a whole. */
export type DraftProps = {
  draft: LmsCourseDraft;
  /** Takes the whole draft, or an update from the draft as it is at that moment (for an upload that finishes later). */
  setDraft: (next: LmsCourseDraft | ((current: LmsCourseDraft) => LmsCourseDraft)) => void;
  readOnly: boolean;
};

/**
 * `/staff/courses/[id]`: the course editor (plan section 11). Admins save a draft, which is staged once the course is published; only the
 * Master Admin publishes it (D10). Instructors see their own course's questions only.
 */
export function CourseEditor({ id }: { id: string }) {
  const { t } = useLocale();
  const role = useLmsRole();
  const query = useStaffCourse(id);
  const [tab, setTab] = useState<EditorTab>("details");

  if (query.isPending) {
    return (
      <>
        <PageHeader title={t("courses.staff.loading")} breadcrumbs={[{ label: t("courses.staff.home"), href: "/staff" }, { label: t("courses.staff.listTitle"), href: "/staff/courses" }]} />
        <Skeleton variant="card" count={3} />
      </>
    );
  }
  if (query.error instanceof ApiError && query.error.status === 403) {
    return <EmptyState title={t("courses.errors.forbidden")} action={<Button variant="secondary" href="/staff/courses">{t("courses.staff.listTitle")}</Button>} />;
  }
  if (query.isError || !query.data) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  const course = query.data;
  const instructorOnly = role === "INSTRUCTOR";
  const tabs: { value: EditorTab; label: string; badge?: number }[] = instructorOnly
    ? [{ value: "questions", label: t("courses.staff.tab.questions") }]
    : [
        { value: "details", label: t("courses.staff.tab.details") },
        { value: "content", label: t("courses.staff.tab.content") },
        { value: "pricing", label: t("courses.staff.tab.pricing") },
        { value: "people", label: t("courses.staff.tab.people") },
        { value: "students", label: t("courses.staff.tab.students"), badge: course.enrolled || undefined },
        { value: "questions", label: t("courses.staff.tab.questions") },
        { value: "reviews", label: t("courses.staff.tab.reviews") },
        { value: "announcements", label: t("courses.staff.tab.announcements") },
        { value: "changes", label: t("courses.staff.tab.changes"), badge: course.changes.length || undefined },
      ];
  const active = tabs.some((item) => item.value === tab) ? tab : tabs[0].value;

  return (
    <>
      <EditorHeader course={course} role={role} />
      <Tabs
        ariaLabel={t("courses.staff.tabsLabel")}
        wrap
        value={active}
        onChange={(value) => setTab(value as EditorTab)}
        tabs={tabs}
      />
      <div className="mt-5">
        <Workspace
          key={`${course.status}|${course.stagedAt ?? ""}|${course.publishedAt ?? ""}`}
          course={course}
          tab={active}
          readOnly={instructorOnly}
          onTab={setTab}
        />
      </div>
    </>
  );
}

function EditorHeader({ course, role }: { course: LmsStaffCourse; role: ReturnType<typeof useLmsRole> }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const action = useCourseAction(course.id);
  const remove = useDeleteCourse(course.id);
  const { toast } = useToast();
  const errorText = useErrorText();
  const [confirm, setConfirm] = useState<null | "archive" | "delete">(null);
  const masterAdmin = role === "MASTER_ADMIN";
  const title = pickTitle(course.live, locale);
  const statusTone = course.status === "PUBLISHED" ? "ok" : course.status === "DRAFT" ? "warn" : "muted";

  function run(name: "publish" | "discard" | "archive" | "restore", success: string) {
    action.mutate(name, {
      onSuccess: () => toast({ title: success, tone: "ok" }),
      onError: (error) => toast({ title: errorText(error), tone: "danger" }),
    });
  }

  return (
    <>
    <PageHeader
      title={title || t("courses.staff.untitled")}
      breadcrumbs={[
        { label: t("courses.staff.home"), href: "/staff" },
        { label: t("courses.staff.listTitle"), href: "/staff/courses" },
        { label: title || t("courses.staff.untitled") },
      ]}
      actions={
        <div className="grid gap-2 sm:justify-items-end">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={statusTone}>{t(`courses.status.${course.status}`)}</Pill>
            {course.staged ? <Pill tone="accent">{t("courses.staff.changesWaiting")}</Pill> : null}
            <span className="text-meta text-muted">
              {t("courses.staff.enrolledCount", { count: formatNumber(course.enrolled, locale) })}
            </span>
          </div>
          {masterAdmin ? (
            <div className="flex flex-wrap gap-2">
              {course.status === "PUBLISHED" ? (
                <Button size="sm" variant="secondary" onClick={() => setConfirm("archive")}>{t("courses.staff.archive")}</Button>
              ) : course.status === "ARCHIVED" ? (
                <Button size="sm" variant="secondary" loading={action.isPending} onClick={() => run("restore", t("courses.staff.restored"))}>
                  {t("courses.staff.restore")}
                </Button>
              ) : null}
              {course.deletable ? (
                <Button size="sm" variant="danger" onClick={() => setConfirm("delete")}>{t("courses.staff.delete")}</Button>
              ) : null}
            </div>
          ) : null}
        </div>
      }
    />
    {confirm === "archive" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirm(null)}
          title={t("courses.staff.archiveTitle")}
          body={t("courses.staff.archiveBody")}
          confirmLabel={t("courses.staff.archive")}
          tone="danger"
          onConfirm={async () => {
            await action.mutateAsync("archive");
            setConfirm(null);
          }}
        />
      ) : null}
      {confirm === "delete" ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirm(null)}
          title={t("courses.staff.deleteTitle")}
          body={t("courses.staff.deleteBody")}
          confirmLabel={t("courses.staff.delete")}
          tone="danger"
          onConfirm={async () => {
            await remove.mutateAsync(undefined);
            router.push("/staff/courses");
          }}
        />
    ) : null}
    </>
  );
}

/** Holds the draft for the active tab. Remounted when the server's revision changes, so it always starts from what is saved. */
function Workspace({ course, tab, readOnly, onTab }: { course: LmsStaffCourse; tab: EditorTab; readOnly: boolean; onTab: (tab: EditorTab) => void }) {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const base = course.staged ?? course.live;
  const [draft, setDraft] = useState<LmsCourseDraft>(base);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  const save = useSaveDraft(course.id);
  const action = useCourseAction(course.id);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const errorText = useErrorText();
  const canPublish = role === "MASTER_ADMIN" && !dirty && (course.status === "DRAFT" || Boolean(course.staged));
  const canSave = !readOnly && dirty && role !== null;

  function doSave(then?: () => void) {
    setFieldErrors({});
    save.mutate(draft, {
      onSuccess: (saved) => {
        // The server's answer is the saved course. Its shape can differ from what was typed (empty strings, omitted nulls), so the
        // editor takes the answer as its draft; otherwise the typed copy stays "changed" and Publish stays hidden until a refresh.
        queryClient.setQueryData(staffLmsKeys.course(course.id), saved);
        setDraft(saved.staged ?? saved.live);
        toast({ title: course.status === "DRAFT" ? t("courses.staff.saved") : t("courses.staff.stagedSaved"), tone: "ok" });
        then?.();
      },
      onError: (error) => {
        // Field errors go under their fields (the Details tab shows them); the toast still says what went wrong.
        if (error instanceof ApiError && error.fieldErrors) {
          setFieldErrors(Object.fromEntries(error.fieldErrors.map((problem) => [problem.field, problem.message])));
        }
        toast({ title: errorText(error), tone: "danger" });
      },
    });
  }

  const props: DraftProps = { draft, setDraft, readOnly: readOnly || role === null };

  return (
    <div className="grid gap-4">
      {course.status === "PUBLISHED" && !readOnly ? (
        <p className="rounded-card border border-border bg-card px-4 py-3 text-body text-muted">
          {role === "MASTER_ADMIN" ? t("courses.staff.liveNoteMaster") : t("courses.staff.liveNoteStaff")}
        </p>
      ) : null}
      {tab === "details" ? <DetailsTab {...props} errors={fieldErrors} /> : null}
      {tab === "content" ? <ContentTab {...props} /> : null}
      {tab === "pricing" ? <PricingTab {...props} /> : null}
      {tab === "people" ? <PeopleTab {...props} /> : null}
      {tab === "students" ? <StudentsTab courseId={course.id} /> : null}
      {tab === "questions" ? <QuestionsTab courseId={course.id} /> : null}
      {tab === "reviews" ? <ReviewsTab courseId={course.id} /> : null}
      {tab === "announcements" ? <AnnouncementsTab courseId={course.id} /> : null}
      {tab === "changes" ? <ChangesTab course={course} onEdit={() => onTab("details")} /> : null}

      {tab !== "students" && tab !== "questions" && tab !== "reviews" && tab !== "announcements" && tab !== "changes" && !readOnly ? (
        <Savebar
          dirty={dirty}
          canSave={canSave}
          saving={save.isPending}
          onSave={() => doSave()}
          onDiscard={() => setDraft(base)}
          staged={Boolean(course.staged)}
          stagedInfo={course.stagedAt ? t("courses.staff.stagedBy", { when: formatDateTime(course.stagedAt, locale) }) : null}
          canDiscard={role === "MASTER_ADMIN" || role === "SYSTEM_ADMIN"}
          canPublish={canPublish}
          publishing={action.isPending}
          onPublish={() =>
            action.mutate("publish", {
              onSuccess: () => toast({ title: t("courses.staff.published"), tone: "ok" }),
              onError: (error) => toast({ title: errorText(error), tone: "danger" }),
            })
          }
          onDiscardStaged={() =>
            action.mutate("discard", {
              onSuccess: () => toast({ title: t("courses.staff.discarded"), tone: "ok" }),
            })
          }
        />
      ) : null}
    </div>
  );
}

function Savebar(props: {
  dirty: boolean;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  staged: boolean;
  stagedInfo: string | null;
  canDiscard: boolean;
  canPublish: boolean;
  publishing: boolean;
  onPublish: () => void;
  onDiscardStaged: () => void;
}) {
  const { t } = useLocale();
  return (
    <div className="sticky bottom-[var(--tabbar-h,0px)] z-20 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card/95 p-3 backdrop-blur">
      <span className="text-meta text-muted">
        {props.dirty ? t("courses.staff.unsaved") : props.stagedInfo ?? (props.staged ? t("courses.staff.stagedNote") : t("courses.staff.savedNote"))}
      </span>
      <div className="flex flex-wrap gap-2">
        {props.dirty ? (
          <Button variant="ghost" onClick={props.onDiscard}>{t("courses.staff.revert")}</Button>
        ) : null}
        {props.staged && !props.dirty && props.canDiscard ? (
          <Button variant="ghost" onClick={props.onDiscardStaged}>{t("courses.staff.discardStaged")}</Button>
        ) : null}
        <Button variant="secondary" disabled={!props.canSave} loading={props.saving} onClick={props.onSave}>
          {t("courses.staff.save")}
        </Button>
        {props.canPublish ? (
          <Button loading={props.publishing} onClick={props.onPublish}>{t("courses.staff.publish")}</Button>
        ) : null}
      </div>
    </div>
  );
}

export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <span className="text-meta font-medium text-muted">{label}</span>
      {children}
    </div>
  );
}

