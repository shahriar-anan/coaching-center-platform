"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatDateTime } from "@/lib/format";
import { useCourseAction } from "@/lib/api/lms/staff";
import type { LmsChange, LmsStaffCourse } from "@/lib/api/lms/types";
import { useLmsRole, useErrorText } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

/** The change list the Master Admin reads before publishing (D10): every field, section and item that the staged revision changes. */
export function ChangesTab({ course, onEdit }: { course: LmsStaffCourse; onEdit: () => void }) {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const action = useCourseAction(course.id);
  const { toast } = useToast();
  const errorText = useErrorText();
  const [confirm, setConfirm] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  if (!course.staged) {
    return (
      <div className="grid gap-4">
        <EmptyState
          title={course.status === "DRAFT" ? t("courses.staff.changesDraft") : t("courses.staff.changesNone")}
          body={course.status === "DRAFT" ? t("courses.staff.changesDraftBody") : t("courses.staff.changesNoneBody")}
          action={<Button variant="secondary" onClick={onEdit}>{t("courses.staff.toEditor")}</Button>}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="rounded-card border border-border bg-card p-4 text-body">
        {t("courses.staff.stagedBy", { when: course.stagedAt ? formatDateTime(course.stagedAt, locale) : "" })}
        {course.stagedBy ? ` · ${course.stagedBy}` : ""}
      </p>
      <ol className="grid gap-2">
        {course.changes.map((change, index) => (
          <li key={`${change.key}-${index}`} className="grid gap-1 rounded-card border border-border bg-card p-3">
            <span className="font-semibold">{changeText(t, change)}</span>
            {change.before !== undefined || change.after !== undefined ? (
              <span className="grid gap-0.5 text-meta sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-3">
                <span className="text-muted">{t("courses.staff.changeWas")}</span>
                <span className="truncate text-muted line-through">{change.before || t("courses.staff.changeEmpty")}</span>
                <span className="text-muted">{t("courses.staff.changeNow")}</span>
                <span className="truncate">{change.after || t("courses.staff.changeEmpty")}</span>
              </span>
            ) : null}
          </li>
        ))}
      </ol>
      {role === "MASTER_ADMIN" ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" loading={action.isPending && action.variables === "discard"} onClick={() => setDiscarding(true)}>
            {t("courses.staff.discardStaged")}
          </Button>
          <Button onClick={() => setConfirm(true)}>{t("courses.staff.publish")}</Button>
        </div>
      ) : (
        <p className="text-meta text-muted">{t("courses.staff.waitForMaster")}</p>
      )}
      {discarding ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDiscarding(false)}
          title={t("courses.staff.discardTitle")}
          body={t("courses.staff.discardBody")}
          confirmLabel={t("courses.staff.discardStaged")}
          tone="danger"
          onConfirm={async () => {
            try {
              await action.mutateAsync("discard");
              toast({ title: t("courses.staff.discarded"), tone: "ok" });
            } catch (error) {
              toast({ title: errorText(error), tone: "danger" });
            }
            setDiscarding(false);
          }}
        />
      ) : null}
      {confirm ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirm(false)}
          title={t("courses.staff.publishTitle")}
          body={t("courses.staff.publishBody", { count: String(course.changes.length) })}
          confirmLabel={t("courses.staff.publish")}
          onConfirm={async () => {
            try {
              await action.mutateAsync("publish");
              toast({ title: t("courses.staff.published"), tone: "ok" });
            } catch (error) {
              toast({ title: errorText(error), tone: "danger" });
            }
            setConfirm(false);
          }}
        />
      ) : null}
    </div>
  );
}

/** The sentence for one change. Keys live under courses.changes; a field name is part of the key. */
export function changeText(t: (key: string, params?: Record<string, string | number>) => string, change: LmsChange): string {
  if (change.key.startsWith("fields.")) {
    return t("courses.changes.fieldChanged", { field: t(`courses.changes.${change.key}`) });
  }
  return t(`courses.changes.${change.key}`, change.params);
}
