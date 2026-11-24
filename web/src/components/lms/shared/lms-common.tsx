"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FlaskConical, RotateCcw } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { ApiError, errorMessageKey } from "@/lib/api/errors";
import { lmsKeys } from "@/lib/api/lms/hooks";
import { PREVIEW_ROLES, PREVIEW_SCENARIOS, setPreviewState, usePreviewState } from "@/lib/api/lms/preview/scenario";
import { resetPreviewData } from "@/lib/api/lms/preview/store";
import type { LmsEnrolmentStatus, LmsInstalmentState, LmsItemKind, LmsItemState, LmsStaffRole } from "@/lib/api/lms/types";
import { useRole } from "@/lib/auth/guards";
import { useSession } from "@/lib/auth/session-context";
import { lmsPreview } from "@/lib/config";
import { cn } from "@/components/ui/cn";
import type { PillTone } from "@/components/ui/pill";

/**
 * The staff role the course pages act as. In the preview it is the preview bar's choice, so every role's screens can be seen from
 * one login; otherwise the signed-in role.
 */
export function useLmsRole(): LmsStaffRole | null {
  const preview = usePreviewState();
  const { role } = useRole();
  if (lmsPreview) return preview.role;
  return role && role !== "STUDENT" ? role : null;
}

/** Whether the course pages treat the visitor as a signed-in student. The preview's "not signed in" state says no. */
export function useLmsSignedIn(): boolean {
  const preview = usePreviewState();
  const { session } = useSession();
  if (lmsPreview) return preview.scenario !== "VISITOR";
  return session.status === "authenticated" && session.user.role === "STUDENT";
}

/** A refusal's text: the preview and the API send course refusals as i18n keys under courses.errors. */
export function useErrorText() {
  const { t } = useLocale();
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      if (error.message.startsWith("courses.")) return t(error.message);
      return t(errorMessageKey(error.code));
    }
    return t("courses.errors.generic");
  };
}

/**
 * The preview bar (stage U, dev only): sample data notice, the student state and staff role switches, and a reset. Switching
 * refreshes every course query so the page redraws in the new state.
 */
export function PreviewBar({ audience }: { audience: "student" | "staff" }) {
  const { t } = useLocale();
  const state = usePreviewState();
  const client = useQueryClient();
  if (!lmsPreview) return null;
  const refresh = () => void client.invalidateQueries({ queryKey: lmsKeys.all });
  return (
    <div
      role="region"
      aria-label={t("courses.preview.label")}
      className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-dashed border-warn bg-warn/10 px-3 py-2 text-meta"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <FlaskConical aria-hidden="true" className="size-4" />
        {t("courses.preview.title")}
      </span>
      {audience === "student" ? (
        <label className="inline-flex items-center gap-2">
          <span className="text-muted">{t("courses.preview.student")}</span>
          <select
            className="min-h-9 rounded-control border border-border bg-card px-2 text-meta"
            value={state.scenario}
            onChange={(event) => {
              setPreviewState({ scenario: event.target.value as (typeof PREVIEW_SCENARIOS)[number] });
              refresh();
            }}
          >
            {PREVIEW_SCENARIOS.map((scenario) => (
              <option key={scenario} value={scenario}>
                {t(`courses.preview.scenarios.${scenario}`)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className="inline-flex items-center gap-2">
          <span className="text-muted">{t("courses.preview.role")}</span>
          <select
            className="min-h-9 rounded-control border border-border bg-card px-2 text-meta"
            value={state.role}
            onChange={(event) => {
              setPreviewState({ role: event.target.value as LmsStaffRole });
              refresh();
            }}
          >
            {PREVIEW_ROLES.map((role) => (
              <option key={role} value={role}>
                {t(`courses.roles.${role}`)}
              </option>
            ))}
          </select>
        </label>
      )}
      <button
        type="button"
        className="inline-flex min-h-9 items-center gap-1.5 rounded-control px-2 text-muted hover:text-text"
        onClick={() => {
          resetPreviewData();
          refresh();
        }}
      >
        <RotateCcw aria-hidden="true" className="size-3.5" />
        {t("courses.preview.reset")}
      </button>
    </div>
  );
}

/** A course cover in a 16:9 frame, with the brand gradient and the title until an image is uploaded (as package covers). */
export function CourseCover({ src, title, className, band = false }: { src: string | null; title: string; className?: string; band?: boolean }) {
  const { t } = useLocale();
  return (
    <div className={cn("relative w-full overflow-hidden bg-band text-on-band", band ? "h-40 lg:aspect-video lg:h-auto" : "aspect-video", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={t("courses.coverAlt", { title })} loading="lazy" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-br from-band via-band to-accent/70">
          <span className="absolute -end-8 -top-8 size-40 rounded-full bg-accent/20" />
          <span className="absolute -bottom-10 -start-6 size-32 rounded-full bg-on-band/10" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-4 text-center">
            <span className="line-clamp-2 max-w-full break-words text-card-title text-on-band sm:line-clamp-3">{title}</span>
            <span className="text-meta font-semibold uppercase tracking-widest text-on-band/80">{t("courses.coverWord")}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export const ENROLMENT_TONE: Record<LmsEnrolmentStatus, PillTone> = {
  COMPLETED: "ok",
  ACTIVE: "ok",
  DUE_SOON: "warn",
  OVERDUE: "danger",
  LOCKED: "danger",
  ENDED: "muted",
  REVOKED: "muted",
};

export const INSTALMENT_TONE: Record<LmsInstalmentState, PillTone> = {
  PAID: "ok",
  PART_PAID: "accent",
  DUE_SOON: "warn",
  DUE: "warn",
  OVERDUE: "danger",
  UPCOMING: "muted",
};

export const ITEM_STATE_TONE: Record<LmsItemState, PillTone> = {
  OPEN: "ok",
  SOON: "muted",
  SIGN_IN: "accent",
  BUY: "muted",
  OVERDUE: "danger",
  ENDED: "muted",
};

export function kindKey(kind: LmsItemKind): string {
  return `courses.kinds.${kind}`;
}

/** A course path. */
export const coursePath = (id: string) => `/courses/${id}`;
export const learnPath = (courseId: string, itemId: string) => `/courses/${courseId}/learn/${itemId}`;
export const staffCoursePath = (id: string) => `/staff/courses/${id}`;
