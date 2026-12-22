import Image from "next/image";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { staffHref } from "@/lib/config";
import { examPath } from "@/components/student/catalog/catalog-helpers";
import { useUpcomingExams, type UpcomingExam } from "@/lib/api/exam/catalog";
import { useHomepageVideo, type HomepageVideo } from "@/lib/api/site/homepage-video";
import { formatNumber, formatRelative, pickTitle } from "@/lib/format";
import { useServerNow } from "@/lib/time/clock";
import { nextExams } from "@/components/student/landing/landing-data";
import { useLocale } from "@/i18n/locale-context";

/** Who is looking at the homepage: a visitor gets "Create account", a signed-in student the dashboard, staff the admin panel. */
export type HeroViewer = "visitor" | "student" | "staff";

/**
 * The first screen: a navy band with the promise and one link (create an account, or back to the dashboard or admin panel). Beside
 * it, the Master Admin's homepage videos as a row to swipe through when any are set; otherwise a white card with the next live
 * exam and the time left to it (as in the client's page design); and only when no exam is coming either, the drawn picture in
 * a rounded frame. On phones the picture follows the text. The band leaves room at its foot for the figures card,
 * which floats over its lower edge (see Numbers).
 */
export function Hero({ viewer = "visitor" }: { viewer?: HeroViewer }) {
  const { t } = useLocale();
  const homepageVideo = useHomepageVideo();
  const videos = homepageVideo.data?.videos ?? [];
  const next =
    viewer === "student"
      ? { href: "/dashboard", label: t("home.studentDashboard") }
      : viewer === "staff"
        ? { href: staffHref("/staff"), label: t("home.staffPanel") }
        : { href: "/register", label: t("landing.ctaSignUp") };
  return (
    <section
      aria-labelledby="landing-hero"
      className="relative overflow-hidden bg-band bg-[linear-gradient(135deg,color-mix(in_oklab,var(--band)_88%,black)_0%,var(--band)_45%,color-mix(in_oklab,var(--band)_82%,#3b6cc4)_100%)] px-4 pb-40 pt-10 text-on-band md:pb-52 md:pt-14"
    >
      {/* A soft gold light behind the picture. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_45%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%)]"
      />
      <div
        className={cn(
          "relative mx-auto grid max-w-6xl items-center gap-10 lg:gap-14",
          // The landscape video, picture and exam card share one split.
          "md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]",
        )}
      >
        <div>
          <h1
            id="landing-hero"
            className="max-w-[20ch] font-display text-[30px] font-extrabold leading-[1.15] tracking-[-0.01em] md:text-[38px] lg:text-[46px]"
          >
            {t("landing.heroTitle")}
          </h1>
          <p className="mt-4 max-w-xl text-body text-on-band/80">{t("landing.heroLead")}</p>

          <Link
            href={next.href}
            className="group mt-9 inline-flex min-h-12 items-center gap-3 rounded-full bg-accent py-2 pe-2 ps-7 text-body font-bold text-on-accent shadow-elev-3 ring-4 ring-accent/20 fx-transition duration-200 hover:ring-8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            {next.label}
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-full bg-on-accent/15">
              <ArrowRight className="size-[18px] fx-transition duration-200 fx:group-hover:translate-x-0.5 rtl:rotate-180" />
            </span>
          </Link>
        </div>

        {videos.length > 0 ? <VideoCarousel videos={videos} /> : homepageVideo.isPending ? null : <NextExamOrPhoto />}
      </div>
    </section>
  );
}

/**
 * The fallback picture: an illustration drawn for the site (scales of justice, law books, a gavel, a courthouse behind, in the
 * navy and gold of the brand), in a landscape frame with rounded corners and the same thin gold outline set off behind it as the
 * video frames have, so an illustration and a video look alike.
 */
function HeroArt() {
  const { t } = useLocale();
  return (
    // The outline sits up and to the end of the picture, inside this box, so its outer edge lines up with the page's content edge.
    <div className="relative w-full p-2.5">
      <span aria-hidden="true" className="absolute inset-0 rounded-3xl border-2 border-accent/70" />
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl shadow-elev-3">
        <Image
          src="/brand/hero-art.svg"
          alt={t("landing.photoAlt")}
          width={800}
          height={450}
          priority
          unoptimized
          className="absolute inset-0 size-full object-cover"
        />
      </div>
    </div>
  );
}

/** With no video: the next live exam as a card, or the drawn picture when no exam is announced. */
function NextExamOrPhoto() {
  const mcq = useUpcomingExams("MCQ");
  const written = useUpcomingExams("WRITTEN");
  if (mcq.isPending || written.isPending) return null;
  const [exam] = nextExams([mcq.data ?? [], written.data ?? []], 1);
  return exam && exam.liveAt ? <NextExamCard exam={exam} liveAt={exam.liveAt} /> : <HeroArt />;
}

/** A two-digit number in the reader's digits. */
function pad(value: number, locale: "en" | "bn") {
  return `${value < 10 ? formatNumber(0, locale) : ""}${formatNumber(value, locale)}`;
}

/** The soonest exam on a white card: its name, days, hours and minutes left, and a button to its page. */
function NextExamCard({ exam, liveAt }: { exam: UpcomingExam; liveAt: string }) {
  const { t, locale } = useLocale();
  const now = useServerNow(30_000);
  // Once the start has passed (and the window has not closed) the exam is live: the card says so instead of counting zeros.
  const endsAt = exam.endAt ? Date.parse(exam.endAt) : null;
  if (Date.parse(liveAt) <= now && (endsAt === null || endsAt > now)) {
    return <LiveExamCard exam={exam} liveAt={Date.parse(liveAt)} endsAt={endsAt} now={now} />;
  }
  const left = Math.max(0, Date.parse(liveAt) - now);
  const parts = [
    { key: "nextExamDays", value: Math.floor(left / 86_400_000) },
    { key: "nextExamHours", value: Math.floor((left % 86_400_000) / 3_600_000) },
    { key: "nextExamMinutes", value: Math.floor((left % 3_600_000) / 60_000) },
  ];
  return (
    <div className="w-full rounded-2xl bg-card p-5 text-text shadow-elev-3 md:ms-auto md:max-w-md md:p-6">
      <p className="text-label font-bold text-action">{t("landing.nextExamLabel")}</p>
      <h2 className="mt-1 line-clamp-2 font-display text-xl font-extrabold leading-snug md:text-2xl">{pickTitle(exam, locale)}</h2>
      <div role="timer" className="mt-4 grid grid-cols-3 gap-2 text-center">
        {parts.map((part) => (
          <div key={part.key} className="rounded-control bg-bg px-2 py-3">
            <div className="font-display text-2xl font-extrabold tabular-nums md:text-3xl">{pad(part.value, locale)}</div>
            <div className="mt-0.5 text-meta text-muted">{t(`landing.${part.key}`)}</div>
          </div>
        ))}
      </div>
      <Link
        href={examPath(exam.id)}
        prefetch
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-control bg-action px-5 text-label font-bold text-on-action fx-transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {t("landing.nextExamCta")}
      </Link>
    </div>
  );
}

/**
 * The card for an exam that is on now: a quiet "Live now" tag with a softly pulsing dot, the exam name, a thin bar for how much of
 * the window has gone with the time left under it, and the same navy button as the upcoming card. Red stays on the tag alone.
 */
function LiveExamCard({ exam, liveAt, endsAt, now }: { exam: UpcomingExam; liveAt: number; endsAt: number | null; now: number }) {
  const { t, locale } = useLocale();
  const left = endsAt === null ? null : Math.max(0, endsAt - now);
  const share = endsAt === null || endsAt <= liveAt ? null : Math.min(100, Math.max(4, ((now - liveAt) / (endsAt - liveAt)) * 100));
  return (
    <div className="w-full rounded-2xl border border-border/60 bg-card bg-[linear-gradient(160deg,transparent_55%,rgb(30_76_138/0.07))] p-5 text-text shadow-elev-3 md:ms-auto md:max-w-md md:p-6">
      <p className="inline-flex items-center gap-2 rounded-full bg-danger/10 px-3 py-1 text-label font-bold text-danger">
        <span aria-hidden="true" className="relative flex size-2">
          <span className="absolute inline-flex size-full rounded-full bg-danger/70 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-danger/80" />
        </span>
        {t("landing.nextExamLive")}
      </p>
      <h2 className="mt-3 line-clamp-2 font-display text-xl font-extrabold leading-snug md:text-2xl">{pickTitle(exam, locale)}</h2>
      {left !== null ? (
        <div className="mt-4">
          {share !== null ? (
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-border/70">
              <div className="h-full rounded-full bg-action" style={{ width: `${share}%` }} />
            </div>
          ) : null}
          <p role="timer" className="mt-2 text-meta text-muted">
            {t("landing.nextExamEnds", { time: formatRelative(left, locale) })}
          </p>
        </div>
      ) : null}
      <Link
        href={examPath(exam.id)}
        prefetch
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-control bg-action px-5 text-label font-bold text-on-action fx-transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {t("landing.nextExamLiveCta")}
        <ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
      </Link>
    </div>
  );
}

/**
 * The homepage videos in 16:9 frames side by side, with the same thin gold outline set off behind them. A visitor swipes (or uses
 * the arrows or dots) to the next one; each starts as YouTube's still, and a player loads only when play is pressed, and stops when
 * the visitor moves to another video. One video shows plain, with no arrows or dots.
 */
function VideoCarousel({ videos }: { videos: HomepageVideo[] }) {
  const { t } = useLocale();
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const many = videos.length > 1;

  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const index = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
    // Moving to another video stops the one that was playing.
    setActive((previous) => {
      if (previous !== index) setPlaying(null);
      return previous === index ? previous : index;
    });
  }, []);
  const go = (index: number) => {
    const el = scroller.current;
    if (!el) return;
    const target = Math.min(videos.length - 1, Math.max(0, index));
    el.scrollTo({ left: target * el.clientWidth * (getComputedStyle(el).direction === "rtl" ? -1 : 1), behavior: "smooth" });
  };

  return (
    // The outline sits up and to the end of the videos, inside this box, so its outer edge lines up with the page's content edge
    // (the figures card under the hero ends at the same line).
    <div className="w-full">
      <div className="relative p-2.5">
        <span aria-hidden="true" className="absolute inset-0 rounded-3xl border-2 border-accent/70" />
        <div className="relative">
        <div
          ref={scroller}
          onScroll={onScroll}
          className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-2xl shadow-elev-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {videos.map((video, index) => (
            <div
              key={video.videoId}
              role={many ? "group" : undefined}
              aria-label={many ? t("landing.videoSlide", { n: formatNumber(index + 1, "en"), total: formatNumber(videos.length, "en") }) : undefined}
              className="w-full shrink-0 snap-center"
            >
              <VideoFrame
                video={video}
                playing={playing === video.videoId}
                onPlay={() => setPlaying(video.videoId)}
              />
            </div>
          ))}
        </div>
        {many ? (
          <>
            <ArrowButton side="start" label={t("landing.videoPrev")} disabled={active === 0} onClick={() => go(active - 1)} />
            <ArrowButton side="end" label={t("landing.videoNext")} disabled={active === videos.length - 1} onClick={() => go(active + 1)} />
          </>
        ) : null}
        </div>
      </div>
      {many ? (
        <div className="mt-1 flex justify-center gap-2">
          {videos.map((video, index) => (
            <button
              key={video.videoId}
              type="button"
              onClick={() => go(index)}
              aria-label={t("landing.videoSlide", { n: formatNumber(index + 1, "en"), total: formatNumber(videos.length, "en") })}
              aria-current={index === active}
              className="grid size-6 place-items-center focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              <span className={cn("h-2 rounded-full fx-transition", index === active ? "w-6 bg-accent" : "w-2 bg-on-band/40")} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** A round arrow over the edge of the videos; hidden on phones, where the visitor swipes. */
function ArrowButton({ side, label, disabled, onClick }: { side: "start" | "end"; label: string; disabled: boolean; onClick: () => void }) {
  const Icon = side === "start" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-band/70 text-on-band shadow-elev-2 fx-transition hover:bg-band disabled:opacity-0 focus-visible:outline-2 focus-visible:outline-accent md:grid",
        side === "start" ? "start-2 rtl:rotate-180" : "end-2 rtl:rotate-180",
      )}
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}

/**
 * One video in a 16:9 frame. It starts as YouTube's still with a gold play button, and the player (youtube-nocookie, no related
 * videos from other channels) loads only when the visitor presses play, so the first screen stays light and nothing plays by itself.
 */
function VideoFrame({ video, playing, onPlay }: { video: HomepageVideo; playing: boolean; onPlay: () => void }) {
  const { t } = useLocale();
  const { videoId, title } = video;
  const label = title ? t("landing.videoPlayNamed", { title }) : t("landing.videoPlay");
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&playsinline=1`}
          title={title ?? t("landing.videoTitle")}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          className="absolute inset-0 size-full"
        />
      ) : (
        <button
          type="button"
          onClick={onPlay}
          aria-label={label}
          className="group absolute inset-0 size-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
        >
          {/* YouTube's own still. The 4:3 file has bars above and below a 16:9 video; covering the frame crops them off. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- an image from YouTube, not a local file */}
          <img
            src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-cover fx-transition duration-500 fx:group-hover:scale-[1.03]"
          />
          <span aria-hidden="true" className="absolute inset-0 bg-band/25 fx-transition group-hover:bg-band/10" />
          <span
            aria-hidden="true"
            className="absolute start-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-accent text-on-accent shadow-elev-3 ring-8 ring-accent/25 fx-transition duration-300 fx:group-hover:scale-110 md:size-20"
          >
            <Play className="ms-1 size-7 fill-current md:size-8" />
          </span>
        </button>
      )}
    </div>
  );
}
