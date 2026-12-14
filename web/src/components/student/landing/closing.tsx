import Link from "next/link";
import { useLocale } from "@/i18n/locale-context";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-band";
/** Navy on the gold band: the solid button is the sign-up, the outline one the packages. */
const PRIMARY = `inline-flex min-h-12 w-full items-center justify-center rounded-control bg-band px-7 text-label font-bold text-on-band shadow-elev-2 fx-transition hover:shadow-elev-3 sm:w-auto fx:hover:-translate-y-0.5 ${FOCUS}`;
const SECONDARY = `inline-flex min-h-12 w-full items-center justify-center rounded-control border-2 border-band bg-accent px-7 text-label font-bold text-band fx-transition hover:bg-band hover:text-on-band sm:w-auto ${FOCUS}`;

/** Arch outlines from the inside out, sharing one centre line and one foot. */
const ARCHES = [
  { width: 150, height: 200 },
  { width: 250, height: 320 },
  { width: 350, height: 440 },
  { width: 450, height: 560 },
];

/**
 * The last call before the footer, on a gold band so it stands apart from the navy footer under it: the title and lead on the
 * left, the two buttons on the right from md up, and the sign-in link under the lead. Behind the buttons, nested arch outlines
 * in faint navy echo the hero's courthouse window. Stacked on phones, where the arches step back to the far corner.
 */
export function Closing() {
  const { t } = useLocale();
  return (
    <section aria-labelledby="landing-closing" className="relative overflow-hidden bg-accent bg-[linear-gradient(115deg,color-mix(in_oklab,var(--accent)_92%,black)_0%,var(--accent)_40%,color-mix(in_oklab,var(--accent)_78%,white)_70%,var(--accent)_100%)] px-4 py-14 text-band md:py-20">
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 end-[-140px] w-0 md:end-[12%]">
        {ARCHES.map((arch) => (
          <span
            key={arch.width}
            className="absolute bottom-[-2px] left-0 -translate-x-1/2 rounded-t-full border-2 border-b-0 border-band/[0.13]"
            style={{ width: arch.width, height: arch.height }}
          />
        ))}
      </div>
      <div className="relative mx-auto grid max-w-6xl gap-8 md:grid-cols-[1fr_auto] md:items-center md:gap-12">
        <div className="grid gap-3">
          <h2 id="landing-closing" className="max-w-[22ch] font-display text-[26px] font-extrabold leading-tight tracking-[-0.015em] md:text-[38px]">
            {t("landing.closingTitle")}
          </h2>
          <p className="max-w-2xl text-body text-band/85">{t("landing.closingLead")}</p>
          <Link href="/login" className={`mt-1 justify-self-start font-bold underline decoration-2 underline-offset-[6px] ${FOCUS}`}>
            {t("landing.closingLogin")}
          </Link>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/register" className={PRIMARY}>
            {t("landing.ctaSignUp")}
          </Link>
          <Link href="/packages" className={SECONDARY}>
            {t("landing.closingPackages")}
          </Link>
        </div>
      </div>
    </section>
  );
}
