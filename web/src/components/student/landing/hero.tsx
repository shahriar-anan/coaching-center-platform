import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Play } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { staffHref } from "@/lib/config";
import { useHomepageVideo } from "@/lib/api/site/homepage-video";
import { useLocale } from "@/i18n/locale-context";

/** Who is looking at the homepage: a visitor gets "Create account", a signed-in student the dashboard, staff the admin panel. */
export type HeroViewer = "visitor" | "student" | "staff";

/**
 * The first screen: a navy band with the promise and one link (create an account, or back to the dashboard or admin panel). Beside
 * it, the Master Admin's homepage video in a landscape frame when one is set, or else the classroom photo in an arched frame, the
 * shape of a courthouse window. On phones the picture follows the text. The band leaves room at its foot for the figures card,
 * which floats over its lower edge (see Numbers).
 */
export function Hero({ viewer = "visitor" }: { viewer?: HeroViewer }) {
  const { t } = useLocale();
  const homepageVideo = useHomepageVideo();
  const videoId = homepageVideo.data?.videoId ?? null;
  const video = videoId ? { videoId, title: homepageVideo.data?.title ?? null } : null;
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
      {/* A soft gold light behind the photo. Decorative. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_45%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%)]"
      />
      <div
        className={cn(
          "relative mx-auto grid max-w-6xl items-center gap-10 lg:gap-14",
          // A landscape video needs the wider column; the tall photo the narrower one.
          video ? "md:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]" : "md:grid-cols-[1.3fr_0.7fr] lg:gap-16",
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

        {video ? <VideoFrame videoId={video.videoId} title={video.title} /> : <ArchPhoto />}
      </div>
    </section>
  );
}

/** The classroom photo with a rounded top, and a thin gold outline of the same arch set off behind it. */
function ArchPhoto() {
  const { t } = useLocale();
  return (
    // The outline sits up and to the end of the photo, inside this box, so its outer edge lines up with the page's content edge.
    <div className="relative mx-auto w-full max-w-[242px] ps-0 pe-3 pt-3 sm:max-w-[292px] md:mx-0 md:max-w-[320px] md:justify-self-end md:pe-5 md:pt-5">
      <span aria-hidden="true" className="absolute bottom-3 end-0 start-3 top-0 rounded-t-full border-2 border-accent/70 md:bottom-5 md:start-5" />
      {/* The photo still carries the old banner's navy wedge at its lower left, so it is drawn a little larger from the top right
          corner and the wedge falls outside the arch. */}
      <div className="relative aspect-[419/582] w-full overflow-hidden rounded-t-full shadow-elev-3">
        <Image
          src="/brand/classroom.webp"
          alt={t("landing.photoAlt")}
          width={419}
          height={582}
          priority
          sizes="(min-width: 768px) 400px, 380px"
          className="absolute inset-0 size-full origin-top-right scale-[1.32] object-cover"
        />
      </div>
    </div>
  );
}

/**
 * The homepage video in a 16:9 frame with the same thin gold outline set off behind it. It starts as YouTube's still with a gold
 * play button, and the player (youtube-nocookie, no related videos from other channels) loads only when the visitor presses play,
 * so the first screen stays light and nothing plays by itself.
 */
function VideoFrame({ videoId, title }: { videoId: string; title: string | null }) {
  const { t } = useLocale();
  const [playing, setPlaying] = useState(false);
  const label = title ? t("landing.videoPlayNamed", { title }) : t("landing.videoPlay");
  return (
    // The outline sits up and to the end of the video, inside this box, so its outer edge lines up with the page's content edge
    // (the figures card under the hero ends at the same line).
    <div className="relative w-full pe-3 pt-3 md:pe-4 md:pt-4">
      <span aria-hidden="true" className="absolute bottom-3 end-0 start-3 top-0 rounded-2xl border-2 border-accent/70 md:bottom-4 md:start-4" />
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-elev-3">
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
            onClick={() => setPlaying(true)}
            aria-label={label}
            className="group absolute inset-0 size-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent"
          >
            {/* YouTube's own still. The 4:3 file has bars above and below a 16:9 video; covering the frame crops them off. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- an image from YouTube, not a local file */}
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt=""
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
    </div>
  );
}
