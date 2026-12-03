"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, SkipForward, Smartphone } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { fetchPlay, reportProgress } from "@/lib/api/lms/hooks";
import { decodePlayToken } from "@/lib/api/lms/play-token";
import type { LmsPlay, LmsProgressResult } from "@/lib/api/lms/types";
import { formatClock } from "@/lib/format";
import { cn } from "@/components/ui/cn";
import { useErrorText } from "@/components/lms/shared/lms-common";

/* ------------------------------------------------------------------ the YouTube IFrame API, typed as far as we use it */

type YtPlayer = {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  setPlaybackRate(rate: number): void;
  /** Not in the typed API, but present: unloads a player module such as the captions. */
  unloadModule?(name: string): void;
  destroy(): void;
};

type YtNamespace = {
  Player: new (
    element: HTMLElement,
    options: {
      host?: string;
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YtPlayer }) => void;
        onStateChange?: (event: { data: number; target: YtPlayer }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YtPlayer;
  PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
};

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YtNamespace> | null = null;

function loadYoutubeApi(): Promise<YtNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error("youtube-api"));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const REPORT_EVERY_MS = 15_000;

/** True on iPhone and iPad Safari, where a page element cannot go full screen: the player fills the window instead. */
function nativeFullscreenWorks(element: HTMLElement | null): boolean {
  if (!element || typeof document === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return !ios && typeof element.requestFullscreen === "function" && document.fullscreenEnabled;
}

type Phase = "idle" | "loading" | "ready" | "error";

/**
 * The class player (plan section 8, D14). YouTube's own controls are off; ours sit under the picture. A clear layer over the picture
 * takes every click, so YouTube's logo, title, "Watch on YouTube", share and suggestions cannot be reached; while paused or at the end
 * our own cover hides YouTube's pause and end screens. The video id arrives only when play is pressed, scrambled. The student's name
 * and phone are in a strip under the controls (and above the picture in full screen), never on the picture.
 */
export function VideoPlayer({
  itemId,
  title,
  nextHref,
  nextTitle,
  onProgress,
}: {
  itemId: string;
  title: string;
  nextHref?: string | null;
  /** Shown on the end screen's Next button. */
  nextTitle?: string | null;
  onProgress?: (result: LmsProgressResult) => void;
}) {
  const { t, locale } = useLocale();
  const errorText = useErrorText();
  const frameRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YtPlayer | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [play, setPlay] = useState<LmsPlay | null>(null);
  const [state, setState] = useState<number>(-1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState<"off" | "native" | "window">("off");
  const [masked, setMasked] = useState(true);
  const pending = useRef<[number, number][]>([]);
  const stretch = useRef<[number, number] | null>(null);
  // Set on the first report; the interval below reads it, so the reference is taken when the player mounts.
  const lastSent = useRef(0);

  const playing = state === 1 || state === 3;
  const ended = state === 0;

  /* --- progress: each watched second counts once; stretches go to the API every 15 s and on pause, end and leave --- */
  // The page passes a new onProgress on every render: keep the latest one in a ref so that a re-render does not change flush.
  const onProgressRef = useRef(onProgress);
  useEffect(() => {
    onProgressRef.current = onProgress;
  }, [onProgress]);

  const flush = useCallback(() => {
    if (stretch.current && stretch.current[1] > stretch.current[0]) pending.current.push([...stretch.current]);
    stretch.current = null;
    const ranges = pending.current.splice(0);
    lastSent.current = Date.now();
    if (!ranges.length) return;
    reportProgress(itemId, { ranges })
      .then((result) => onProgressRef.current?.(result))
      .catch(() => {
        /* a lost report only loses a few seconds of the count */
      });
  }, [itemId]);

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // The player is gone while our state still says "playing": show the start cover again so Play can start it anew.
  const lost = useCallback(() => {
    setPhase("idle");
    setState(-1);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) {
        lost();
        return;
      }
      const now = Math.floor(player.getCurrentTime());
      setTime(player.getCurrentTime());
      const total = player.getDuration();
      if (total) setDuration(total);
      const current = stretch.current;
      if (current && now >= current[1] && now - current[1] <= 2) current[1] = now;
      else {
        if (current && current[1] > current[0]) pending.current.push([...current]);
        stretch.current = [now, now];
      }
      if (Date.now() - lastSent.current >= REPORT_EVERY_MS) flush();
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playing, flush, lost]);

  // Only on leaving the page or changing the item, never on a re-render: a re-render must not destroy the picture.
  useEffect(() => () => {
    flushRef.current();
    playerRef.current?.destroy();
    playerRef.current = null;
    lost();
  }, [itemId, lost]);

  /* --- YouTube's title shows for a few seconds when playback starts: keep the top of the picture covered then --- */
  useEffect(() => {
    if (state !== 1) return;
    const timer = window.setTimeout(() => setMasked(false), 4000);
    return () => window.clearTimeout(timer);
  }, [state]);

  async function start() {
    setPhase("loading");
    setError(null);
    try {
      const [grant, YT] = await Promise.all([fetchPlay(itemId), loadYoutubeApi()]);
      setPlay(grant);
      if (grant.durationSeconds) setDuration(grant.durationSeconds);
      if (!mountRef.current) return;
      const target = document.createElement("div");
      mountRef.current.replaceChildren(target);
      playerRef.current = new YT.Player(target, {
        host: "https://www.youtube-nocookie.com",
        videoId: decodePlayToken(grant.token),
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1,
          modestbranding: 1,
          cc_load_policy: 0,
          start: Math.floor(grant.resumeAt),
          origin: window.location.origin,
        },
        events: {
          onReady: (event) => {
            setPhase("ready");
            event.target.playVideo();
          },
          onStateChange: (event) => {
            setState(event.data);
            if (event.data === 1) setMasked(true);
            // Captions are YouTube's own text over the picture; the course does not use them.
            if (event.data === 1) {
              event.target.unloadModule?.("captions");
              event.target.unloadModule?.("cc");
            }
            if (event.data === 2 || event.data === 0) flush();
          },
          onError: () => {
            setPhase("error");
            setError(t("courses.player.videoError"));
          },
        },
      });
    } catch (caught) {
      setPhase("error");
      setError(caught instanceof Error && caught.message === "youtube-api" ? t("courses.player.youtubeBlocked") : errorText(caught));
    }
  }

  function toggle() {
    const player = playerRef.current;
    if (!player) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  }

  function seekBy(delta: number) {
    const player = playerRef.current;
    if (!player) return;
    flush();
    const next = Math.max(0, Math.min((player.getDuration() || duration) - 1, player.getCurrentTime() + delta));
    player.seekTo(next, true);
    setTime(next);
  }

  function seekTo(seconds: number) {
    const player = playerRef.current;
    if (!player) return;
    flush();
    player.seekTo(seconds, true);
    setTime(seconds);
  }

  function changeSpeed(rate: number) {
    setSpeed(rate);
    playerRef.current?.setPlaybackRate(rate);
  }

  async function toggleFull() {
    const frame = frameRef.current;
    if (full === "native") {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (full === "window") {
      setFull("off");
      return;
    }
    if (nativeFullscreenWorks(frame)) {
      await frame!.requestFullscreen().catch(() => setFull("window"));
    } else {
      setFull("window");
    }
  }

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === frameRef.current ? "native" : "off");
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (full !== "window") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setFull("off");
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [full]);

  function onKeyDown(event: React.KeyboardEvent) {
    if (phase !== "ready") return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    if (event.key === " " || event.key === "k") {
      event.preventDefault();
      toggle();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekBy(-10);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      seekBy(10);
    } else if (event.key === "f") {
      void toggleFull();
    }
  }

  const fullscreen = full !== "off";
  const watermark = play ? `${play.watermark.name} · ${play.watermark.phone}` : null;

  const strip = watermark ? (
    <div aria-hidden="true" className="flex h-7 select-none items-center justify-between gap-3 overflow-hidden bg-[#0b1220] px-3 text-[11px] text-white/55">
      <span className="truncate">{watermark}</span>
      <Image src="/brand/logo-light.png" alt="" width={39} height={45} className="h-4 w-auto opacity-60" />
      <span className="hidden truncate sm:inline">{watermark}</span>
    </div>
  ) : null;

  return (
    <div
      ref={frameRef}
      role="region"
      aria-label={t("courses.player.label", { title })}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
      className={cn(
        "overflow-hidden rounded-card bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-accent",
        full === "window" && "fixed inset-0 z-[80] flex flex-col rounded-none",
        full === "native" && "flex flex-col rounded-none",
      )}
    >
      {fullscreen ? strip : null}

      <div className={cn("relative w-full overflow-hidden bg-black", fullscreen ? "min-h-0 flex-1" : "aspect-video")}>
        {/*
          The YouTube frame is taller than the box we show: YouTube then letterboxes the video in the middle, and its own title and
          channel bar (top) and logo (bottom) sit in the black bands, which this box cuts off. The whole picture stays visible.
        */}
        <div
          ref={mountRef}
          className="absolute inset-x-0 [&>iframe]:size-full"
          style={{ top: "calc(-1 * max(16%, 60px))", height: "calc(100% + 2 * max(16%, 60px))" }}
        />

        {/* The clear layer: every click on the picture lands here, never on YouTube's links. */}
        {phase === "ready" ? (
          <button
            type="button"
            aria-label={playing ? t("courses.player.pause") : t("courses.player.play")}
            className="absolute inset-0 z-10 cursor-pointer bg-transparent"
            onClick={toggle}
            onDoubleClick={() => void toggleFull()}
          />
        ) : null}

        {phase === "ready" && playing && masked ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-[18%] bg-gradient-to-b from-black via-black/90 to-transparent" />
        ) : null}

        {/* Before play, while paused and at the end, our cover hides YouTube's own screens. */}
        {phase !== "ready" || (!playing && state !== -1 && state !== 5) ? (
          <div className={cn("absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 p-4 text-center", phase === "ready" ? "bg-[#0b1220]" : "bg-gradient-to-br from-band via-band to-accent/60")}>
            {phase === "error" ? (
              <>
                <p className="max-w-md text-body">{error}</p>
                <button type="button" onClick={() => void start()} className="rounded-full bg-white/15 px-4 py-2 text-body font-semibold hover:bg-white/25">
                  {t("courses.player.retry")}
                </button>
              </>
            ) : ended ? (
              <>
                <p className="text-card-title font-bold">{t("courses.player.finished")}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => seekTo(0)} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 font-semibold hover:bg-white/25">
                    <RotateCcw aria-hidden="true" className="size-4" />
                    {t("courses.player.replay")}
                  </button>
                  {nextHref ? (
                    <a href={nextHref} className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 font-semibold text-on-accent hover:opacity-90">
                      <SkipForward aria-hidden="true" className="size-4" />
                      {nextTitle ? t("courses.player.nextTitle", { title: nextTitle }) : t("courses.player.next")}
                    </a>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  aria-label={t("courses.player.play")}
                  disabled={phase === "loading"}
                  onClick={() => (phase === "ready" ? toggle() : void start())}
                  className="flex size-20 items-center justify-center rounded-full bg-white/90 text-black shadow-lg transition hover:scale-105 disabled:opacity-60"
                >
                  {phase === "loading" ? <span className="size-7 animate-spin rounded-full border-4 border-black/20 border-t-black" /> : <Play aria-hidden="true" className="ms-1 size-9 fill-black" />}
                </button>
                {phase === "idle" ? <p className="line-clamp-2 max-w-lg text-card-title font-bold text-on-band">{title}</p> : null}
                {phase === "ready" ? <p className="text-meta text-white/70">{t("courses.player.paused")}</p> : null}
              </>
            )}
          </div>
        ) : null}

        {full === "window" ? (
          <p className="pointer-events-none absolute inset-x-0 bottom-2 z-40 flex items-center justify-center gap-1.5 text-[11px] text-white/60 landscape:hidden">
            <Smartphone aria-hidden="true" className="size-3.5 rotate-90" />
            {t("courses.player.rotate")}
          </p>
        ) : null}
      </div>

      {/* Our controls, under the picture. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-[#111827] px-2 py-1.5">
        <button type="button" disabled={phase !== "ready"} onClick={toggle} aria-label={playing ? t("courses.player.pause") : t("courses.player.play")} className="flex size-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40">
          {playing ? <Pause aria-hidden="true" className="size-5" /> : <Play aria-hidden="true" className="size-5" />}
        </button>
        <button type="button" disabled={phase !== "ready"} onClick={() => seekBy(-10)} aria-label={t("courses.player.back10")} className="flex size-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40">
          <RotateCcw aria-hidden="true" className="size-4.5" />
        </button>
        <button type="button" disabled={phase !== "ready"} onClick={() => seekBy(10)} aria-label={t("courses.player.forward10")} className="flex size-10 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-40">
          <RotateCw aria-hidden="true" className="size-4.5" />
        </button>
        <span className="min-w-24 text-meta tabular-nums text-white/80">
          {formatClock(time * 1000, locale)} / {duration ? formatClock(duration * 1000, locale) : "–"}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(1, Math.floor(duration))}
          step={1}
          value={Math.floor(time)}
          disabled={phase !== "ready"}
          aria-label={t("courses.player.seek")}
          onChange={(event) => seekTo(Number(event.target.value))}
          className="order-last h-6 w-full min-w-0 flex-1 accent-[var(--color-accent)] sm:order-none sm:w-auto"
        />
        <label className="flex items-center">
          <span className="sr-only">{t("courses.player.speed")}</span>
          <select
            value={speed}
            disabled={phase !== "ready"}
            onChange={(event) => changeSpeed(Number(event.target.value))}
            className="h-9 rounded-control border border-white/20 bg-transparent px-1.5 text-meta text-white disabled:opacity-40 [&>option]:text-black"
          >
            {SPEEDS.map((rate) => (
              <option key={rate} value={rate}>
                {rate}×
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void toggleFull()} aria-label={fullscreen ? t("courses.player.exitFull") : t("courses.player.full")} className="flex size-10 items-center justify-center rounded-full hover:bg-white/10">
          {fullscreen ? <Minimize aria-hidden="true" className="size-5" /> : <Maximize aria-hidden="true" className="size-5" />}
        </button>
      </div>

      {strip}
    </div>
  );
}
