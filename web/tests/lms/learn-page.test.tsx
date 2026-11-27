import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/courses";
import { LearnPage } from "@/components/lms/student/learn-page";
import type { LmsItemDetail, LmsItemView } from "@/lib/api/lms/types";
import { fixtures, renderWithProviders } from "../helpers";

const data = vi.hoisted(() => ({ detail: null as LmsItemDetail | null }));
const markDone = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/lms/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/lms/hooks")>()),
  useLmsItem: () => ({ data: data.detail, isPending: false, isError: false, error: null, refetch: vi.fn() }),
  useLmsQuestions: () => ({ data: { questions: [], remainingToday: 10 }, isPending: false, isError: false, refetch: vi.fn() }),
  useMarkDone: () => ({ mutate: markDone, isPending: false }),
}));

// The player itself is not under test: it needs the video service.
vi.mock("@/components/lms/student/video-player", () => ({
  VideoPlayer: () => <div data-testid="player" />,
}));

function classItem(over: Partial<LmsItemView>): LmsItemView {
  return {
    id: "i1",
    sectionId: "s1",
    kind: "CLASS",
    titleEn: "First class",
    titleBn: "প্রথম ক্লাস",
    free: false,
    availableFrom: null,
    durationMinutes: 10,
    live: false,
    thumbnailUrl: null,
    exam: null,
    pdf: null,
    state: "OPEN",
    done: false,
    watchedPercent: 0,
    ...over,
  };
}

beforeEach(() => {
  markDone.mockReset();
  const first = classItem({});
  const second = classItem({ id: "i2", titleEn: "Second class", titleBn: "দ্বিতীয় ক্লাস" });
  data.detail = {
    item: first,
    courseId: "c1",
    courseTitleEn: "Course one",
    courseTitleBn: "কোর্স এক",
    notesEn: "",
    notesBn: "",
    attachments: [],
    sections: [{ id: "s1", titleEn: "Week 1", titleBn: "সপ্তাহ ১", items: [first, second] }],
    previousId: null,
    nextId: "i2",
    canAsk: true,
  };
});

describe("learn page (plan section 10)", () => {
  it("names the next class on the Next button", () => {
    renderWithProviders(<LearnPage itemId="i1" />, { user: fixtures.student, locale: "en" });
    const nav = screen.getByRole("navigation", { name: en.learn.stepNav });
    expect(within(nav).getByText("Second class")).toBeInTheDocument();
  });

  it("marks the class done when the student presses Mark as done", () => {
    renderWithProviders(<LearnPage itemId="i1" />, { user: fixtures.student, locale: "en" });
    fireEvent.click(screen.getByRole("button", { name: en.learn.markDone }));
    expect(markDone).toHaveBeenCalledWith(true, expect.any(Object));
  });

  it("opens the questions in a dialog for this class", () => {
    renderWithProviders(<LearnPage itemId="i1" />, { user: fixtures.student, locale: "en" });
    fireEvent.click(screen.getByRole("button", { name: en.learn.questions }));
    expect(screen.getByRole("dialog", { name: en.qa.title })).toBeInTheDocument();
  });
});
