"use client";

import { useLocale } from "@/i18n/locale-context";
import { ApiError, errorMessageKey } from "@/lib/api/errors";
import type { LmsEnrolmentStatus, LmsInstalmentState, LmsItemKind, LmsItemState, LmsStaffRole } from "@/lib/api/lms/types";
import { useRole } from "@/lib/auth/guards";
import { useSession } from "@/lib/auth/session-context";
import { apiUrl } from "@/lib/config";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import type { PillTone } from "@/components/ui/pill";

/** The staff role the course pages act as: the signed-in role, or null for a student or a visitor. */
export function useLmsRole(): LmsStaffRole | null {
  const { role } = useRole();
  return role && role !== "STUDENT" ? role : null;
}

/** Whether the course pages treat the visitor as a signed-in student. */
export function useLmsSignedIn(): boolean {
  const { session } = useSession();
  return session.status === "authenticated" && session.user.role === "STUDENT";
}

/** A course picture's address: the API's own paths go to the API, as package covers do (B1-01). */
export function assetSrc(url: string): string {
  return url.startsWith("/") ? apiUrl(url) : url;
}

/** A counted phrase: the key ending in "One" for exactly one (B1-11). */
export function countKey(key: string, count: number): string {
  return count === 1 ? `${key}One` : key;
}

/** The last day of access: the API's end is the midnight after it (B5-05). */
export function lastAccessDay(accessEndsAt: string): string {
  return new Date(Date.parse(accessEndsAt) - 1000).toISOString();
}

/** A refusal's text: the API sends course refusals as i18n keys under courses.errors. */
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

/** A course cover in a 16:9 frame, with the brand gradient and the title until an image is uploaded (as package covers). */
export function CourseCover({ src, title, className, band = false }: { src: string | null; title: string; className?: string; band?: boolean }) {
  const { t } = useLocale();
  return (
    <div className={cn("relative w-full overflow-hidden bg-band text-on-band", band ? "h-40 lg:aspect-video lg:h-auto" : "aspect-video", fx.zoomFrame, className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={assetSrc(src)} alt={t("courses.coverAlt", { title })} loading="lazy" className={cn("absolute inset-0 size-full object-cover", fx.zoomImage)} />
      ) : (
        <div aria-hidden="true" className={cn("absolute inset-0 bg-gradient-to-br from-band via-band to-accent/70", fx.zoomImage)}>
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
