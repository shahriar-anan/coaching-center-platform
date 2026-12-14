import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { ArrowUpRight, Check, Gavel, Scale } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { coursesEnabled } from "@/lib/config";
import { useLocale } from "@/i18n/locale-context";
import { Section } from "@/components/student/landing/section";

type TrackKey = "Bjs" | "Bar";

const TRACKS: { key: TrackKey; icon: LucideIcon }[] = [
  { key: "Bjs", icon: Gavel },
  { key: "Bar", icon: Scale },
];

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * One of the two choices on the left: the exam's icon, its short name, and what it leads to. The chosen one is navy with a gold
 * edge and its arrow turned; the other lifts and takes a gold border on hover.
 */
function TrackTab({
  track,
  icon: Icon,
  selected,
  onSelect,
  onKeyDown,
  tabRef,
}: {
  track: TrackKey;
  icon: LucideIcon;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  tabRef: (node: HTMLButtonElement | null) => void;
}) {
  const { t } = useLocale();
  return (
    <button
      ref={tabRef}
      type="button"
      role="tab"
      id={`landing-track-tab-${track}`}
      aria-selected={selected}
      aria-controls="landing-track-panel"
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      className={cn(
        "group relative flex w-full items-center gap-4 overflow-hidden rounded-card border p-4 text-start fx-transition duration-300 md:p-5",
        FOCUS,
        selected
          ? "border-band bg-band text-on-band shadow-elev-2"
          : "border-border bg-card text-text hover:border-accent fx:hover:-translate-y-0.5 fx:hover:shadow-elev-2",
      )}
    >
      {/* The gold edge of the chosen tab grows in from the top. */}
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 start-0 w-1 origin-top bg-accent fx-transition duration-300",
          selected ? "scale-y-100" : "scale-y-0",
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "grid size-12 shrink-0 place-items-center rounded-control fx-transition duration-300",
          selected ? "bg-accent text-on-accent" : "bg-accent/15 text-text-accent fx:group-hover:scale-105",
        )}
      >
        <Icon className="size-6" />
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="font-display text-lg font-extrabold leading-tight">{t(`landing.track${track}Short`)}</span>
        <span className={cn("text-meta", selected ? "text-on-band/75" : "text-muted")}>{t(`landing.track${track}Tag`)}</span>
      </span>
      <ArrowUpRight
        aria-hidden="true"
        className={cn(
          "size-5 shrink-0 fx-transition duration-300",
          selected ? "rotate-45 text-accent" : "text-muted fx:group-hover:-translate-y-0.5 fx:group-hover:translate-x-0.5",
        )}
      />
    </button>
  );
}

/**
 * The chosen exam in full: a large faint icon in the corner, the full name, who it is for, five points that rise in one after
 * another each time the choice changes, and the two ways into its exams.
 */
function TrackPanel({ track, icon: Icon }: { track: TrackKey; icon: LucideIcon }) {
  const { t } = useLocale();
  const points = [1, 2, 3, 4, 5].map((n) => t(`landing.track${track}${n}`));
  return (
    <div
      role="tabpanel"
      id="landing-track-panel"
      aria-labelledby={`landing-track-tab-${track}`}
      className="relative h-full overflow-hidden rounded-card border border-border bg-card p-6 md:p-8"
    >
      {/* A soft gold light and the exam's icon, large and faint, in the top corner. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_70%)]"
      />
      <Icon aria-hidden="true" className="pointer-events-none absolute -end-6 -top-6 size-44 rotate-12 text-accent/10" strokeWidth={1.25} />

      {/* Keyed by the track, so the content plays its entrance again when the choice changes. */}
      <div key={track} className="relative">
        <h3 className="font-display text-[20px] font-extrabold leading-snug fx:animate-rise-in md:text-[22px]">
          {t(`landing.track${track}Title`)}
        </h3>
        <p className="mt-1.5 max-w-xl text-body text-muted fx:animate-rise-in">{t(`landing.track${track}Lead`)}</p>
        <ul className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {points.map((point, index) => (
            <li
              key={point}
              className="flex gap-3 text-body fx:animate-rise-in"
              style={{ animationDelay: `${80 + index * 60}ms` }}
            >
              <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                <Check className="size-3.5" strokeWidth={3} />
              </span>
              {point}
            </li>
          ))}
        </ul>
        {/* The way in: the exams first (solid), then the courses and the packages. Courses only while the courses switch is on. */}
        <div className="mt-7 flex flex-wrap gap-3">
          {[
            { href: "/exams", label: t("landing.trackExamsLink") },
            ...(coursesEnabled ? [{ href: "/courses", label: t("landing.trackCoursesLink") }] : []),
            { href: "/packages", label: t("landing.trackPackagesLink") },
          ].map((link, index) => (
            <Link
              key={link.href}
              href={link.href}
              prefetch={false}
              className={cn(
                "inline-flex min-h-11 items-center rounded-control px-5 text-label font-bold fx-transition",
                index === 0
                  ? "bg-action text-on-action hover:opacity-90 fx:hover:-translate-y-0.5"
                  : "border border-border-control text-text hover:border-accent hover:text-text-accent",
                FOCUS,
              )}
            >
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * "What are you preparing for?": the two exams as a chooser. The choices sit on the left (stacked above the panel on phones), the
 * chosen exam in full on the right. Tabs follow the ARIA tabs pattern: arrow keys move between them, Home and End jump to the ends.
 */
export function Tracks() {
  const { t } = useLocale();
  const [chosen, setChosen] = useState<TrackKey>("Bjs");
  const tabs = useRef<Record<TrackKey, HTMLButtonElement | null>>({ Bjs: null, Bar: null });
  const current = TRACKS.find((track) => track.key === chosen) ?? TRACKS[0];

  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TRACKS.findIndex((track) => track.key === chosen);
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % TRACKS.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + TRACKS.length) % TRACKS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = TRACKS.length - 1;
    else return;
    event.preventDefault();
    const key = TRACKS[next].key;
    setChosen(key);
    tabs.current[key]?.focus();
  };

  return (
    <Section id="landing-tracks" title={t("landing.tracksTitle")} subtitle={t("landing.tracksSubtitle")}>
      <div className="grid gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.6fr)] md:gap-6">
        <div role="tablist" aria-label={t("landing.tracksLabel")} aria-orientation="vertical" className="grid content-start gap-3">
          {TRACKS.map((track) => (
            <TrackTab
              key={track.key}
              track={track.key}
              icon={track.icon}
              selected={track.key === chosen}
              onSelect={() => setChosen(track.key)}
              onKeyDown={move}
              tabRef={(node) => {
                tabs.current[track.key] = node;
              }}
            />
          ))}
        </div>
        <TrackPanel track={current.key} icon={current.icon} />
      </div>
    </Section>
  );
}
