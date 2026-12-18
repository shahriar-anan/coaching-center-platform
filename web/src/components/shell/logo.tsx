"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";
import { cn } from "@/components/ui/cn";

/**
 * The brand: the school's own mark, in a light and a dark version (from the old
 * site's logo files), next to the brand name. Links to the site home, relative,
 * on either surface.
 */
/**
 * `compact` hides the wordmark below 400 px, so the student header fits at large text sizes (the mark and the name stay for screen readers).
 * `phoneMark` hides the wordmark below 640 px, so the student header shows the mark alone on phones (the name stays for screen readers).
 * `rail` is for the staff sidebar, which is dark in both themes: it always uses the mark for dark backgrounds and the rail colours.
 * `size` `lg` is for the landing page's taller header: a bigger mark and a bigger name from desktop width up.
 */
export function Logo({
  className,
  href = "/",
  compact = false,
  phoneMark = false,
  tone = "surface",
  wordmark = true,
  size = "md",
}: {
  className?: string;
  href?: string;
  compact?: boolean;
  phoneMark?: boolean;
  tone?: "surface" | "rail";
  /** Off on the collapsed rail: the name is kept for screen readers and hidden on screen. */
  wordmark?: boolean;
  size?: "md" | "lg";
}) {
  const { t } = useLocale();
  const rail = tone === "rail";
  const large = size === "lg";
  const [brandFirst = "", ...brandWords] = t("common.brand.name").split(" ");
  const brandRest = brandWords.join(" ");
  const markSize = large ? "h-11 w-auto sm:h-14 lg:h-16" : "h-10 w-auto sm:h-12";
  return (
    <Link
      href={href}
      aria-label={t("common.brand.home")}
      className={cn(
        "inline-flex min-w-0 items-center gap-2 text-section",
        rail ? "text-sidebar-text" : "text-text",
        className,
      )}
    >
      {rail ? null : <Image src="/brand/logo-light.png" alt="" width={35} height={40} className={cn(markSize, "dark:hidden")} />}
      <Image
        src="/brand/logo-dark.png"
        alt=""
        width={40}
        height={40}
        className={cn(markSize, rail ? "block" : "hidden dark:block")}
      />
      <span
        className={cn(
          "truncate font-[family-name:var(--font-brand)] uppercase leading-none",
          large ? "text-lg sm:text-xl lg:text-2xl" : "text-[15px] sm:text-lg",
          compact && "max-[399px]:sr-only",
          phoneMark && "max-sm:sr-only",
          !wordmark && "sr-only",
        )}
      >
        <span className="font-extrabold tracking-[0.14em]">{brandFirst}</span>
        {brandRest ? (
          <span className={cn("ms-[0.35em] font-semibold tracking-[0.22em]", rail ? "text-[#9cc0ec]" : "text-text-accent")}>{brandRest}</span>
        ) : null}
      </span>
    </Link>
  );
}
