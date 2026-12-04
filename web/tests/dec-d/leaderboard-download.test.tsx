import { Suspense } from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import LeaderboardPage from "@/app/(staff)/staff/exams/[examId]/leaderboard/page";
import { downloadResultExport } from "@/lib/api/exam/staff-ops";
import type { Me } from "@/lib/api/exam/types";
import { fixtures, renderWithProviders } from "../helpers";
import { mockApi } from "../helpers/mock-api";
import { routerState } from "../helpers/router";

vi.mock("@/lib/api/exam/staff-ops", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/api/exam/staff-ops")>();
  return {
    ...mod,
    downloadResultExport: vi.fn(async () => undefined),
    downloadLeaderboardCsv: vi.fn(async () => undefined),
  };
});

const EXAM = "eeeeeeee-0000-4000-8000-000000000001";
const CSV = "CSV ডাউনলোড";
const PDF = "PDF ডাউনলোড";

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

const LIVE_ROW = {
  participantId: "11111111-0000-4000-8000-000000000001",
  rank: 1,
  name: "Rahim",
  studentCode: "S001",
  attemptKind: "LIVE",
  attemptNo: 1,
  status: "SUBMITTED",
  tag: "PASS",
  score: 9,
  maximum: 10,
  percent: 90,
  submittedAt: "2026-10-24T06:20:00Z",
  liveScore: null,
  liveMaximum: null,
  liveTag: null,
};

function resultExport(rows: unknown[]) {
  return (req: { url: URL }) => ({
    examId: EXAM,
    titleEn: "Penal Code",
    titleBn: "পেনাল কোড",
    examType: "MCQ",
    view: req.url.searchParams.get("view") ?? "live",
    generatedAt: "2026-10-24T07:00:00Z",
    rows,
  });
}

function routes(rows: unknown[], instructorRows: unknown[] = rows) {
  return {
    [`GET /api/v1/live-exams/${EXAM}`]: EXAM_VIEW,
    [`GET /api/v1/live-exams/${EXAM}/results-export`]: resultExport(rows),
    [`GET /api/v1/live-exams/${EXAM}/leaderboard`]: { rows: instructorRows },
  };
}

function renderPage(user: Me) {
  return renderWithProviders(
    <Suspense fallback={null}>
      <LeaderboardPage params={resolved({ examId: EXAM })} />
    </Suspense>,
    { user, route: `/staff/exams/${EXAM}/leaderboard` },
  );
}

describe("staff result lists", () => {
  it("shows CSV and PDF buttons to Master Admin and downloads the live board as CSV", async () => {
    const user = userEvent.setup();
    mockApi(routes([LIVE_ROW]));
    renderPage(fixtures.masterAdmin);

    const csv = await screen.findByRole("button", { name: CSV });
    expect(screen.getByRole("button", { name: PDF })).toBeInTheDocument();
    await user.click(csv);

    await waitFor(() => expect(downloadResultExport).toHaveBeenCalledWith(EXAM, "live", "csv"));
  });

  it("downloads the PDF of the view that is open", async () => {
    const user = userEvent.setup();
    mockApi(routes([LIVE_ROW]));
    renderPage(fixtures.masterAdmin);

    await user.click(await screen.findByRole("button", { name: PDF }));
    await waitFor(() => expect(downloadResultExport).toHaveBeenCalledWith(EXAM, "live", "pdf"));
  });

  it("shows the buttons to System Admin", async () => {
    mockApi(routes([LIVE_ROW]));
    renderPage(fixtures.systemAdmin);

    expect(await screen.findByRole("button", { name: CSV })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: PDF })).toBeInTheDocument();
  });

  it("keeps the buttons enabled while the view has no rows, so the file still downloads with its header", async () => {
    mockApi(routes([]));
    renderPage(fixtures.masterAdmin);

    expect(await screen.findByRole("button", { name: CSV })).toBeEnabled();
    expect(screen.getByRole("button", { name: PDF })).toBeEnabled();
  });

  it("asks the server for the view of the tab that is clicked", async () => {
    const user = userEvent.setup();
    mockApi(routes([LIVE_ROW]));
    renderPage(fixtures.masterAdmin);

    await screen.findByRole("button", { name: CSV });
    await user.click(screen.getByRole("tab", { name: "পুনরায় পরীক্ষা" }));

    await waitFor(() => expect(routerState.replace).toHaveBeenCalledWith(expect.stringContaining("view=retaken"), expect.anything()));
  });

  it("shows the merit list without download buttons to an instructor", async () => {
    mockApi(routes([LIVE_ROW], [{ name: "Rahim", rank: 1, score: 9, maximum: 10, passed: true, percent: 90 }]));
    renderPage(fixtures.instructor);

    expect((await screen.findAllByText("Rahim")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: CSV })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: PDF })).not.toBeInTheDocument();
  });
});
