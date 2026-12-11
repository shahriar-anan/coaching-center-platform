"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { useLocale } from "@/i18n/locale-context";

const POINTS = ["auth.split.point1", "auth.split.point2", "auth.split.point3"] as const;

/**
 * The student sign-in pages from 1024 px up: a navy brand panel beside the form. The panel is decoration only (no links,
 * hidden from assistive technology), so focus order stays on the form. Below 1024 px the panel is hidden and the form fills the width.
 */
export function AuthSplit({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
      <aside
        aria-hidden="true"
        className="relative hidden flex-col justify-between gap-8 overflow-hidden rounded-card bg-band p-8 text-on-band lg:flex"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,color-mix(in_srgb,var(--accent)_25%,transparent),transparent_60%)]"
        />
        <Image src="/brand/logo-dark.png" alt="" width={300} height={300} className="relative size-14 self-start" />
        <div className="relative grid gap-8">
          <p className="text-title tracking-tight">{t("landing.heroTitle")}</p>
          <ul className="grid gap-4">
            {POINTS.map((key) => (
              <li key={key} className="flex items-start gap-3 text-body">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-on-band/10">
                  <Check className="size-4" aria-hidden="true" />
                </span>
                <span className="pt-1.5">{t(key)}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="min-w-0 lg:self-center">{children}</div>
    </div>
  );
}
