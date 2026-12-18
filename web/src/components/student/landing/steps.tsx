import Image from "next/image";
import { useRef } from "react";
import { CalendarClock, CreditCard, Lock, UserPlus, type LucideIcon } from "lucide-react";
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

/** Seconds-scale timing of the journey: each step's number pops in, then the line runs on to the next one. */
const STEP_MS = 950;

/**
 * A journey in three stops. Each step is a numbered circle on a line; when the section scrolls into view the first circle pops in,
 * the line runs on to the next circle, which pops in, and so on, with each step's card rising as its circle arrives. The last
 * circle then gives off a soft ring, the finish. On a desktop the line runs across and the cards sit under the circles; on a phone
 * the line runs down the left side and the cards sit beside the circles. Reduced motion shows everything at once. Under the steps,
 * the payment logos the gateway accepts.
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
      <ol ref={row} className="flex flex-col md:grid md:grid-cols-3">
        {steps.map((step, index) => {
          const Icon = ICONS[index];
          const last = index === steps.length - 1;
          const at = 150 + index * STEP_MS;
          return (
            <li key={step.title} className="relative flex gap-4 pb-8 last:pb-0 md:flex-col md:items-center md:gap-0 md:px-3 md:pb-0">
              {last ? null : (
                <span
                  aria-hidden="true"
                  className="absolute start-7 top-14 h-[calc(100%-3.5rem)] w-[3px] -translate-x-1/2 overflow-hidden rounded-full bg-border md:start-1/2 md:top-7 md:h-[3px] md:w-full md:translate-x-0 md:-translate-y-1/2 rtl:md:-translate-x-0"
                >
                  <span
                    className={cn(
                      "block size-full origin-top bg-accent md:origin-left rtl:md:origin-right fx:transition-transform fx:duration-[800ms] fx:ease-out",
                      shown ? "scale-100" : "fx:scale-y-0 md:fx:scale-y-100 md:fx:scale-x-0",
                    )}
                    style={{ transitionDelay: `${at + 350}ms` }}
                  />
                </span>
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 grid size-14 shrink-0 place-items-center rounded-full bg-accent font-display text-[22px] font-extrabold text-on-accent shadow-elev-2 ring-4 ring-card",
                  "fx:transition-transform fx:duration-500 fx:ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                  shown ? "scale-100" : "fx:scale-0",
                )}
                style={{ transitionDelay: `${at}ms` }}
              >
                {formatNumber(index + 1, locale)}
                {last && shown ? (
                  <span
                    className="pointer-events-none absolute inset-0 rounded-full border-2 border-accent fx:animate-ping"
                    style={{ animationDelay: `${at + 600}ms`, animationIterationCount: 3 }}
                  />
                ) : null}
              </span>
              <div
                className={cn(
                  "min-w-0 flex-1 rounded-card border border-border bg-card p-5 shadow-elev-1 md:mt-6 md:w-full md:flex-none md:text-center",
                  shown ? "fx:animate-rise-in" : "fx:opacity-0",
                )}
                style={{ animationDelay: `${at + 150}ms`, animationDuration: "600ms" }}
              >
                <span aria-hidden="true" className="mb-3 grid size-11 place-items-center rounded-xl bg-[#e9f0fa] text-[#1e4c8a] md:mx-auto dark:bg-accent/15 dark:text-accent">
                  <Icon className="size-5" strokeWidth={1.75} />
                </span>
                <span className="sr-only">{t("landing.stepNumber", { n: formatNumber(index + 1, locale) })}</span>
                <h3 className="font-display text-[19px] font-extrabold leading-snug md:text-[20px]">{step.title}</h3>
                <p className="mt-1.5 text-body text-muted md:mx-auto md:max-w-[30ch]">{step.body}</p>
              </div>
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
