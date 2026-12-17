import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Check,
  FileText,
  Gavel,
  GraduationCap,
  Landmark,
  Scale,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { coursesEnabled } from "@/lib/config";
import { useLocale, type Locale } from "@/i18n/locale-context";
import bnLanding from "@/i18n/messages/bn/landing";
import enLanding from "@/i18n/messages/en/landing";
import { Section } from "@/components/student/landing/section";
import { usePrepTracks, type PrepTrack, type PrepTrackIcon, type PrepTracks } from "@/lib/api/content/prep-tracks";
import { coursesCategoryHref } from "@/lib/api/lms/category-tree";

/** The landing strings, in either language. The preview in the staff editor asks for the language it shows, not the page's. */
type Copy = typeof bnLanding;

/** One way into an exam track: a link with its label. */
type ViewLink = { href: string; label: string };

/** One track as the homepage draws it, whichever source it came from. */
type ViewTrack = {
  id: string;
  icon: LucideIcon;
  short: string;
  tag: string;
  title: string;
  lead: string;
  points: string[];
  links: ViewLink[];
};

type ViewModel = { title: string; subtitle: string; tracks: ViewTrack[] };

export const TRACK_ICONS: Record<PrepTrackIcon, LucideIcon> = {
  gavel: Gavel,
  scale: Scale,
  landmark: Landmark,
  "book-open": BookOpen,
  "graduation-cap": GraduationCap,
  briefcase: Briefcase,
  "file-text": FileText,
  "shield-check": ShieldCheck,
};

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

/** Today's two built-in tracks. They show until an admin saves a version, so nothing changes on screen before then. */
const BUILT_IN: {
  id: string;
  icon: LucideIcon;
  short: keyof Copy;
  tag: keyof Copy;
  title: keyof Copy;
  lead: keyof Copy;
  points: (keyof Copy)[];
}[] = [
  {
    id: "Bjs",
    icon: Gavel,
    short: "trackBjsShort",
    tag: "trackBjsTag",
    title: "trackBjsTitle",
    lead: "trackBjsLead",
    points: ["trackBjs1", "trackBjs2", "trackBjs3", "trackBjs4", "trackBjs5"],
  },
  {
    id: "Bar",
    icon: Scale,
    short: "trackBarShort",
    tag: "trackBarTag",
    title: "trackBarTitle",
    lead: "trackBarLead",
    points: ["trackBar1", "trackBar2", "trackBar3", "trackBar4", "trackBar5"],
  },
];

function builtInModel(copy: Copy): ViewModel {
  const links: ViewLink[] = [
    { href: "/exams", label: copy.trackExamsLink },
    ...(coursesEnabled ? [{ href: "/courses", label: copy.trackCoursesLink }] : []),
    { href: "/packages", label: copy.trackPackagesLink },
  ];
  return {
    title: copy.tracksTitle,
    subtitle: copy.tracksSubtitle,
    tracks: BUILT_IN.map((track) => ({
      id: track.id,
      icon: track.icon,
      short: copy[track.short],
      tag: copy[track.tag],
      title: copy[track.title],
      lead: copy[track.lead],
      points: track.points.map((key) => copy[key]),
      links,
    })),
  };
}

/** The links a saved track shows. A course link is left out while the courses switch is off. */
function linksFor(track: PrepTrack, copy: Copy): ViewLink[] {
  const links: ViewLink[] = [];
  if (track.examLink.show) {
    const id = track.examLink.categoryId;
    const href = id ? (track.examLink.type === "WRITTEN" ? `/written/c/${id}` : `/mcq/c/${id}`) : "/exams";
    links.push({ href, label: copy.trackExamsLink });
  }
  if (track.courseLink.show && coursesEnabled) {
    links.push({
      href: track.courseLink.categoryId ? coursesCategoryHref(track.courseLink.categoryId) : "/courses",
      label: copy.trackCoursesLink,
    });
  }
  if (track.packagesLink.show) {
    links.push({ href: "/packages", label: copy.trackPackagesLink });
  }
  return links;
}

function savedModel(data: PrepTracks, locale: Locale, copy: Copy): ViewModel {
  const pick = (en: string, bn: string) => (locale === "bn" ? bn : en);
  const pickList = (en: string[], bn: string[]) => (locale === "bn" ? bn : en);
  return {
    title: pick(data.titleEn, data.titleBn),
    subtitle: pick(data.subtitleEn, data.subtitleBn),
    tracks: data.tracks.map((track) => ({
      id: track.id,
      icon: TRACK_ICONS[track.icon] ?? Gavel,
      short: pick(track.shortEn, track.shortBn),
      tag: pick(track.tagEn, track.tagBn),
      title: pick(track.titleEn, track.titleBn),
      lead: pick(track.leadEn, track.leadBn),
      points: pickList(track.bulletsEn, track.bulletsBn),
      links: linksFor(track, copy),
    })),
  };
}

/**
 * One of the choices on the left: the exam's icon, its short name, and what it leads to. The chosen one is navy with a gold
 * edge and its arrow turned; the other lifts and takes a gold border on hover.
 */
function TrackTab({
  track,
  selected,
  onSelect,
  onKeyDown,
  tabRef,
}: {
  track: ViewTrack;
  selected: boolean;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  tabRef: (node: HTMLButtonElement | null) => void;
}) {
  const Icon = track.icon;
  return (
    <button
      ref={tabRef}
      type="button"
      role="tab"
      id={`landing-track-tab-${track.id}`}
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
        <span className="font-display text-lg font-extrabold leading-tight">{track.short}</span>
        <span className={cn("text-meta", selected ? "text-on-band/75" : "text-muted")}>{track.tag}</span>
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
 * The chosen track in full: a large faint icon in the corner, the full name, who it is for, its points that rise in one after
 * another each time the choice changes, and the ways into its exams.
 */
function TrackPanel({ track }: { track: ViewTrack }) {
  const Icon = track.icon;
  return (
    <div
      role="tabpanel"
      id="landing-track-panel"
      aria-labelledby={`landing-track-tab-${track.id}`}
      className="relative h-full overflow-hidden rounded-card border border-border bg-card p-6 md:p-8"
    >
      {/* A soft gold light and the exam's icon, large and faint, in the top corner. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -end-24 -top-24 size-72 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_70%)]"
      />
      <Icon aria-hidden="true" className="pointer-events-none absolute -end-6 -top-6 size-44 rotate-12 text-accent/10" strokeWidth={1.25} />

      {/* Keyed by the track, so the content plays its entrance again when the choice changes. */}
      <div key={track.id} className="relative">
        <h3 className="font-display text-[20px] font-extrabold leading-snug fx:animate-rise-in md:text-[22px]">{track.title}</h3>
        <p className="mt-1.5 max-w-xl text-body text-muted fx:animate-rise-in">{track.lead}</p>
        <ul className="mt-5 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {track.points.map((point, index) => (
            <li
              key={`${track.id}-${index}`}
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
          {track.links.map((link, index) => (
            <Link
              key={`${link.href}-${index}`}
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
 * "What are you preparing for?": the choices as a chooser. The choices sit on the left (stacked above the panel on phones), the
 * chosen one in full on the right. Tabs follow the ARIA tabs pattern: arrow keys move between them, Home and End jump to the ends.
 * The text comes from the saved section, or from the built-in text while none is saved. The staff editor's preview uses it too.
 */
export function PrepTracksView({ data, locale }: { data: PrepTracks | null; locale: Locale }) {
  const copy = locale === "bn" ? bnLanding : enLanding;
  const view = data && data.tracks.length > 0 ? savedModel(data, locale, copy) : builtInModel(copy);
  const [chosen, setChosen] = useState<string | null>(null);
  const tabs = useRef<Record<string, HTMLButtonElement | null>>({});
  const current = view.tracks.find((track) => track.id === chosen) ?? view.tracks[0];

  const move = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = view.tracks.findIndex((track) => track.id === current.id);
    const count = view.tracks.length;
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % count;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else return;
    event.preventDefault();
    const id = view.tracks[next].id;
    setChosen(id);
    tabs.current[id]?.focus();
  };

  return (
    <Section id="landing-tracks" title={view.title} subtitle={view.subtitle}>
      <div className="grid gap-4 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.6fr)] md:gap-6">
        <div role="tablist" aria-label={copy.tracksLabel} aria-orientation="vertical" className="grid content-start gap-3">
          {view.tracks.map((track) => (
            <TrackTab
              key={track.id}
              track={track}
              selected={track.id === current.id}
              onSelect={() => setChosen(track.id)}
              onKeyDown={move}
              tabRef={(node) => {
                tabs.current[track.id] = node;
              }}
            />
          ))}
        </div>
        <TrackPanel track={current} />
      </div>
    </Section>
  );
}

/** The homepage section: the saved text, or the built-in text while none is saved or it is still loading. */
export function Tracks() {
  const { locale } = useLocale();
  const prepTracks = usePrepTracks();
  return <PrepTracksView data={prepTracks.data ?? null} locale={locale} />;
}
