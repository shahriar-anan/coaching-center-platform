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

/**
 * Three steps read left to right. Each sits under an arched navy badge, the hero's courthouse-window shape, and a gold rule runs
 * through the badges. When the row first scrolls into view the rule draws across and the steps rise in one after another; that
 * is the section's one piece of motion. Hovering a step turns its badge gold. On phones the steps stack without the rule. Under
 * them, the payment logos the gateway accepts.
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
      <ol ref={row} className="relative grid gap-6 md:grid-cols-3">
        {/* The rule through the badge centres, drawn once the steps are in view. Decorative. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-[16.67%] top-12 hidden h-0.5 bg-border md:block">
          <span
            className={cn(
              "block h-full origin-left bg-accent rtl:origin-right fx:transition-transform fx:duration-1000 fx:ease-out",
              shown ? "scale-x-100" : "fx:scale-x-0",
            )}
          />
        </span>
        {steps.map((step, index) => {
          const Icon = ICONS[index];
          return (
            <li
              key={step.title}
              className={cn("group relative flex flex-col items-center text-center", shown ? "fx:animate-rise-in" : "fx:opacity-0")}
              style={{ animationDelay: `${150 + index * 220}ms`, animationDuration: "500ms" }}
            >
              <span
                aria-hidden="true"
                className="relative z-10 grid h-24 w-[76px] place-items-center rounded-t-full rounded-b-xl bg-band text-accent shadow-elev-2 ring-8 ring-card fx-transition duration-300 group-hover:bg-accent group-hover:text-band fx:group-hover:-translate-y-1"
              >
                <Icon className="mt-3 size-8" strokeWidth={1.6} />
              </span>
              <div className="mt-5 w-full flex-1 rounded-card border border-border bg-inset px-5 pb-6 pt-5 fx-transition duration-300 group-hover:border-accent/60 group-hover:shadow-elev-2">
                <span className="text-label font-extrabold text-text-accent">
                  {t("landing.stepNumber", { n: formatNumber(index + 1, locale) })}
                </span>
                <h3 className="mt-1.5 font-display text-[19px] font-extrabold leading-snug md:text-[20px]">{step.title}</h3>
                <p className="mx-auto mt-2 max-w-[32ch] text-body text-muted">{step.body}</p>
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
