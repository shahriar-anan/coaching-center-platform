import { Suspense } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import LeaderboardPage from "@/app/(staff)/staff/exams/[examId]/leaderboard/page";
import { downloadLeaderboardCsv } from "@/lib/api/exam/staff-ops";
import type { Me } from "@/lib/api/exam/types";
import { fixtures, renderWithProviders } from "../helpers";
import { mockApi } from "../helpers/mock-api";

vi.mock("@/lib/api/exam/staff-ops", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/api/exam/staff-ops")>();
  return { ...mod, downloadLeaderboardCsv: vi.fn(async () => undefined) };
});

const EXAM = "eeeeeeee-0000-4000-8000-000000000001";
const DOWNLOAD = "ডাউনলোড (CSV)";

/** A promise React reads at once, as Next does for route params, so `use()` does not suspend in a test. */
function resolved<T>(value: T): Promise<T> {
  const promise = Promise.resolve(value) as Promise<T> & { status?: string; value?: T };
  promise.status = "fulfilled";
  promise.value = value;
  return promise;
}

const EXAM_VIEW = {
  id: EXAM,
  moduleId: "bbbbbbbb-0000-4000-8000-000000000001",
  examType: "MCQ",
  titleEn: "Penal Code",
  titleBn: "পেনাল কোড",
  liveAt: "2026-10-24T06:00:00Z",
  endAt: "2026-10-24T06:40:00Z",
  status: "PUBLISHED",
};

function routes(rows: unknown[]) {
  return {
    [`GET /api/v1/live-exams/${EXAM}`]: EXAM_VIEW,
    [`GET /api/v1/live-exams/${EXAM}/leaderboard`]: { rows },
  };
}

const ONE_ROW = [{ name: "Rahim", rank: 1, score: 9, maximum: 10, passed: true }];

function renderPage(user: Me) {
  return renderWithProviders(
    <Suspense fallback={null}>
      <LeaderboardPage params={resolved({ examId: EXAM })} />
    </Suspense>,
    { user, route: `/staff/exams/${EXAM}/leaderboard` },
  );
}

describe("staff leaderboard download", () => {
  it("shows the download button to Master Admin and downloads the board of that exam", async () => {
    const user = userEvent.setup();
    mockApi(routes(ONE_ROW));
    renderPage(fixtures.masterAdmin);

    const button = await screen.findByRole("button", { name: DOWNLOAD });
    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);

    await waitFor(() => expect(downloadLeaderboardCsv).toHaveBeenCalledWith(EXAM));
  });

  it("shows the download button to System Admin", async () => {
    mockApi(routes(ONE_ROW));
    renderPage(fixtures.systemAdmin);

    expect(await screen.findByRole("button", { name: DOWNLOAD })).toBeInTheDocument();
  });

  it("does not show the download button to an instructor", async () => {
    mockApi(routes(ONE_ROW));
    renderPage(fixtures.instructor);

    expect((await screen.findAllByText("Rahim")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: DOWNLOAD })).not.toBeInTheDocument();
  });

  it("keeps the download button disabled while the board has no rows", async () => {
    mockApi(routes([]));
    renderPage(fixtures.masterAdmin);

    const button = await screen.findByRole("button", { name: DOWNLOAD });
    expect(button).toBeDisabled();
  });
});
