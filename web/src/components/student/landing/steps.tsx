import Image from "next/image";
import { useRef } from "react";
import { CalendarClock, ChevronRight, CreditCard, Lock, UserPlus, type LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { formatNumber } from "@/lib/format";
import { Section } from "@/components/student/landing/section";
import { useInView } from "@/components/student/landing/in-view";
import { useLocale } from "@/i18n/locale-context";

/**
 * The gateway's payment logos, the same files the purchase sheet shows. Sizes are the files' own
 * proportions at the 32 px height the image is drawn at.
 */
const paymentLogos = [
  { name: "bKash", src: "/brand/payment/bkash.svg", width: 72, height: 32 },
  { name: "Nagad", src: "/brand/payment/nagad.svg", width: 73, height: 32 },
  { name: "Rocket", src: "/brand/payment/rocket.png", width: 48, height: 32 },
  { name: "Visa", src: "/brand/payment/visa.png", width: 48, height: 32 },
];

const ICONS: LucideIcon[] = [UserPlus, CreditCard, CalendarClock];

/**
 * Three steps in one wide card, read left to right: a big step number, the step's icon in a small tile, then the title and the
 * line under it. Thin dividers split the card, with a round arrow on each divider to show the order. When the row first scrolls
 * into view a blue bar draws across the top of each step in turn; that is the section's one piece of motion. On phones the steps
 * stack and the arrows are left out. Under them, the payment logos the gateway accepts.
 */
export function Steps() {
  const { t, locale } = useLocale();
  const row = useRef<HTMLOListElement>(null);
  const shown = useInView(row);
  const steps: { title: string; body: string }[] = [
    { title: t("landing.step1Title"), body: t("landing.step1Body") },
    { title: t("landing.step2Title"), body: t("landing.step2Body") },
    { title: t("landing.step3Title"), body: t("landing.step3Body") },
  ];
  return (
    <Section id="landing-steps" title={t("landing.stepsTitle")} tone="surface">
      <ol
        ref={row}
        className="relative grid divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-card shadow-elev-1 md:grid-cols-3 md:divide-x md:divide-y-0 rtl:md:divide-x-reverse"
      >
        {steps.map((step, index) => {
          const Icon = ICONS[index];
          return (
            <li key={step.title} className="relative p-6 md:p-8">
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-x-0 top-0 h-1 origin-left bg-accent rtl:origin-right fx:transition-transform fx:duration-700 fx:ease-out",
                  shown ? "scale-x-100" : "fx:scale-x-0",
                )}
                style={{ transitionDelay: `${150 + index * 250}ms` }}
              />
              <div className="flex items-start justify-between gap-4">
                <span aria-hidden="true" className="font-display text-[52px] font-extrabold leading-none text-text-accent">
                  {formatNumber(index + 1, locale)}
                </span>
                <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-[#e9f0fa] text-[#1e4c8a] dark:bg-accent/15 dark:text-accent">
                  <Icon className="size-6" strokeWidth={1.75} />
                </span>
              </div>
              <span className="sr-only">{t("landing.stepNumber", { n: formatNumber(index + 1, locale) })}</span>
              <h3 className="mt-5 font-display text-[20px] font-extrabold leading-snug">{step.title}</h3>
              <p className="mt-2 max-w-[34ch] text-body text-muted">{step.body}</p>
              {index < steps.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute end-0 top-1/2 z-10 hidden size-9 -translate-y-1/2 translate-x-1/2 place-items-center rounded-full border border-border bg-card text-text-accent shadow-elev-1 md:grid rtl:-translate-x-1/2"
                >
                  <ChevronRight className="size-4 rtl:rotate-180" />
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="mt-8 flex flex-col gap-4 rounded-card border border-border bg-inset px-5 py-4 md:flex-row md:items-center md:justify-between">
        <p className="flex items-center gap-2 text-body font-semibold">
          <Lock aria-hidden="true" className="size-4 shrink-0 text-text-accent" />
          {t("landing.paySecure")}
        </p>
        {/* White behind each logo, so the colours hold up on the dark theme too. */}
        <ul aria-label={t("landing.paymentsAlt")} className="flex flex-wrap gap-3">
          {paymentLogos.map((logo) => (
            <li key={logo.name} className="flex h-12 items-center justify-center rounded-control border border-border bg-white px-3">
              <Image src={logo.src} alt={logo.name} width={logo.width} height={logo.height} className="h-8 w-auto" />
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
