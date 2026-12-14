import type { ReactNode } from "react";
import { ArrowUpRight, Clock, Phone } from "lucide-react";
import { facebookFind, officeHours, phones, whatsappNumber } from "@/content/site-info";
import { useLocale } from "@/i18n/locale-context";
import { FacebookIcon, WhatsAppIcon } from "@/components/shell/social-icons";

/**
 * Help before signing up, as one navy panel: the question, a line on when to reach us and the office hours on the left, and on
 * the right one row for each way to reach the office (the two phone numbers, WhatsApp and Facebook). Each row is the whole link;
 * on hover its icon turns gold and the arrow moves. A faint arch, the hero's window shape, sits in the panel's corner. The
 * address, email and other links stay in the footer, so the page does not say them twice.
 */
export function Contact() {
  const { t } = useLocale();
  return (
    <section aria-labelledby="landing-help" className="bg-card bg-[image:var(--section-wash)] px-4 py-12 md:py-16">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] bg-band text-on-band shadow-elev-3 ring-1 ring-white/10">
        {/* Gold light at the top left and two arch outlines at the bottom right. Decorative. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_0%,color-mix(in_oklab,var(--accent)_20%,transparent),transparent_55%)]"
        />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 -end-10 h-[340px] w-[240px] rounded-t-full border-[22px] border-white/[0.04]" />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-28 end-[150px] hidden h-[260px] w-[170px] rounded-t-full border-[14px] border-white/[0.03] md:block" />

        <div className="relative grid gap-8 p-6 sm:p-8 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] md:gap-12 md:p-10">
          <div className="flex flex-col">
            <h2 id="landing-help" className="font-display text-[24px] font-extrabold leading-tight tracking-[-0.01em] md:text-[32px]">
              {t("landing.helpTitle")}
            </h2>
            <p className="mt-3 max-w-md text-body text-on-band/75">{t("landing.helpSubtitle")}</p>
            <p className="mt-6 inline-flex items-center gap-2 self-start rounded-full bg-white/[0.08] px-4 py-2 text-label ring-1 ring-white/10 md:mt-auto">
              <Clock aria-hidden="true" className="size-4 shrink-0 text-accent" />
              {t("landing.contactHours")}: <span className="font-bold tabular-nums">{officeHours}</span>
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {phones.map((phone) => (
              <ContactRow key={phone.href} href={`tel:${phone.href}`} icon={<Phone className="size-5" />} label={t("landing.contactCall")}>
                <span className="tabular-nums">{phone.display}</span>
              </ContactRow>
            ))}
            <ContactRow href={`https://wa.me/${whatsappNumber}`} external icon={<WhatsAppIcon className="size-5" />} label={t("landing.contactWhatsapp")}>
              <span className="tabular-nums">{phones[0].display}</span>
            </ContactRow>
            <ContactRow href={facebookFind} external icon={<FacebookIcon className="size-5" />} label="Facebook">
              {t("landing.helpFacebookButton")}
            </ContactRow>
          </ul>
        </div>
      </div>
    </section>
  );
}

function ContactRow({
  href,
  external = false,
  icon,
  label,
  children,
}: {
  href: string;
  external?: boolean;
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <li>
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="group flex h-full min-h-20 items-center gap-4 rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10 fx-transition duration-300 hover:bg-white/[0.09] hover:ring-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span
          aria-hidden="true"
          className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent fx-transition duration-300 group-hover:bg-accent group-hover:text-band"
        >
          {icon}
        </span>
        <span className="grid min-w-0 gap-0.5">
          <span className="text-meta text-on-band/65">{label}</span>{" "}
          <span className="truncate font-display text-[18px] font-extrabold tracking-tight md:text-[20px]">{children}</span>
        </span>
        <ArrowUpRight
          aria-hidden="true"
          className="ms-auto size-5 shrink-0 text-on-band/35 fx-transition duration-300 group-hover:text-accent fx:group-hover:-translate-y-0.5 fx:group-hover:translate-x-0.5 rtl:-scale-x-100"
        />
      </a>
    </li>
  );
}
