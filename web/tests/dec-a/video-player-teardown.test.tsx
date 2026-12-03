import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { VideoPlayer } from "@/components/lms/student/video-player";
import { encodePlayToken } from "@/lib/api/lms/play-token";
import { fixtures, renderWithProviders } from "../helpers";

// Fake YouTube player: records how it was built and how it was torn down. Nothing here touches the network.
type FakeEvents = {
  onReady?: (event: { target: FakePlayer }) => void;
  onStateChange?: (event: { data: number; target: FakePlayer }) => void;
};

class FakePlayer {
  static built: FakePlayer[] = [];
  readonly options: { videoId: string; events: FakeEvents };
  readonly destroy = vi.fn();
  readonly playVideo = vi.fn();
  readonly pauseVideo = vi.fn();

  constructor(_element: HTMLElement, options: { videoId: string; events: FakeEvents }) {
    this.options = options;
    FakePlayer.built.push(this);
  }
  seekTo = vi.fn();
  getCurrentTime = () => 0;
  getDuration = () => 600;
  getPlayerState = () => 1;
  setPlaybackRate = vi.fn();
}

const api = vi.hoisted(() => ({
  fetchPlay: vi.fn(),
  reportProgress: vi.fn(),
}));

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  fetchPlay: api.fetchPlay,
  reportProgress: api.reportProgress,
}));

function setYoutube() {
  (window as unknown as { YT: unknown }).YT = {
    Player: FakePlayer,
    PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
  };
}

beforeEach(() => {
  FakePlayer.built = [];
  api.reportProgress.mockReset();
  api.reportProgress.mockResolvedValue({ watchedPercent: 0, done: false });
  api.fetchPlay.mockReset();
  api.fetchPlay.mockResolvedValue({
    source: "YOUTUBE",
    token: encodePlayToken("abcdefghijk"),
    resumeAt: 0,
    durationSeconds: 600,
    watermark: { name: "Test Student", phone: "0000000000" },
  });
  setYoutube();
});

afterEach(() => {
  delete (window as unknown as { YT?: unknown }).YT;
});

describe("course player survives a page re-render (Part 4)", () => {
  it("keeps the YouTube player when the page passes a new onProgress, and destroys it once on leaving", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = renderWithProviders(
      <VideoPlayer itemId="i1" title="First class" onProgress={first} />,
      { user: fixtures.student, locale: "en" },
    );

    // The cover's Play button starts the player.
    fireEvent.click(screen.getAllByRole("button", { name: en.player.play })[0]);
    await waitFor(() => expect(FakePlayer.built).toHaveLength(1));
    const player = FakePlayer.built[0];
    expect(player.options.videoId).toBe("abcdefghijk");

    // YouTube reports ready and then playing.
    act(() => player.options.events.onReady?.({ target: player }));
    act(() => player.options.events.onStateChange?.({ data: 1, target: player }));

    // The page re-renders with a new callback (as it does after every progress report).
    view.rerender(<VideoPlayer itemId="i1" title="First class" onProgress={second} />);

    expect(player.destroy).not.toHaveBeenCalled();
    expect(FakePlayer.built).toHaveLength(1);

    // Leaving the page: the player is destroyed exactly once.
    view.unmount();
    expect(player.destroy).toHaveBeenCalledTimes(1);
  });
});
