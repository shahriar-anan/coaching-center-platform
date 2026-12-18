import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CategoryExams } from "@/components/student/catalog/category-exams";
import { catalogKeys, categoryExamsUrl } from "@/lib/api/exam/catalog";
import { mockApi, renderWithProviders, routerState } from "../helpers";

const exam = (id: string, titleEn: string) => ({
  id,
  categoryId: "c1",
  examType: "MCQ",
  mode: "LIVE",
  phase: "UPCOMING",
  titleEn,
  titleBn: titleEn,
  liveAt: "2099-01-01T00:00:00Z",
  endAt: "2099-01-01T00:20:00Z",
  popular: false,
  pricing: null,
  packages: [],
});

const page = (content: unknown[], pageNumber: number, totalPages: number) => ({
  content,
  page: pageNumber,
  size: 20,
  totalElements: content.length,
  totalPages,
});

describe("the category exam list (S2.1)", () => {
  it("starts with the category's own exams, and the switch turns on the whole branch", async () => {
    const { calls } = mockApi({
      "GET /api/v1/public/live-exam-categories/c1/exams": () => page([exam("e1", "First exam")], 0, 1),
    });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("First exam")).toBeInTheDocument();
    expect(calls[0].search).toContain("branch=false");
    expect(calls[0].search).toContain("examType=MCQ");

    const toggle = screen.getByRole("switch", { name: "Include exams in subcategories" });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    await waitFor(() => expect(calls.some((call) => call.search.includes("branch=true"))).toBe(true));
    expect(screen.getByRole("switch", { name: "Include exams in subcategories" })).toBeChecked();
  });

  it("loads the next page on Load more, and keeps the rows already shown", async () => {
    mockApi({
      "GET /api/v1/public/live-exam-categories/c1/exams": ({ url }: { url: URL }) =>
        url.searchParams.get("page") === "1"
          ? page([exam("e2", "Second exam")], 1, 2)
          : page([exam("e1", "First exam")], 0, 2),
    });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("First exam")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Second exam")).toBeInTheDocument();
    expect(screen.getByText("First exam")).toBeInTheDocument();
  });

  it("lays the exams out in two columns from lg, with one column below lg and the same gap both ways", async () => {
    mockApi({
      "GET /api/v1/public/live-exam-categories/c1/exams": () => page([exam("e1", "First exam"), exam("e2", "Second exam")], 0, 1),
    });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    const list = (await screen.findByText("First exam")).closest("ul") as HTMLElement;
    expect(list).toHaveClass("grid", "gap-2", "lg:grid-cols-2");
    expect(list).not.toHaveClass("md:grid-cols-2", "sm:grid-cols-2");
    expect(list.children).toHaveLength(2);
    expect(list.children[0]).toHaveClass("min-w-0");
  });

  it("sends the tab from the URL to the API, and a click writes the new tab to the URL (REQ-007)", async () => {
    const { calls } = mockApi({
      "GET /api/v1/public/live-exam-categories/c1/exams": () => page([exam("e1", "First exam")], 0, 1),
    });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en", route: "/mcq/c/c1?view=live" });

    expect(await screen.findByText("First exam")).toBeInTheDocument();
    expect(calls[0].search).toContain("view=LIVE");
    expect(screen.getByRole("button", { name: "Live" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Free" }));
    expect(routerState.replace).toHaveBeenCalledWith("/mcq/c/c1?view=FREE", { scroll: false });
  });

  it("an empty tab says so in its own words, and the coming-soon note waits for All", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": () => page([], 0, 1) });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren={false} />, { locale: "en", route: "/mcq/c/c1?view=FREE" });

    expect(await screen.findByText("No free exams here yet.")).toBeInTheDocument();
    expect(screen.queryByText(/^Coming soon$/i)).not.toBeInTheDocument();
  });

  it("a category with nothing in it and no subcategory shows the coming-soon note", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": () => page([], 0, 1) });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren={false} />, { locale: "en" });

    expect(await screen.findByText(/^Coming soon$/i)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("an empty branch with subcategories gets a plain empty line, not the coming-soon note", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": () => page([], 0, 1) });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("No exams in this category yet.")).toBeInTheDocument();
    expect(screen.queryByText(/^Coming soon$/i)).not.toBeInTheDocument();
  });
});

describe("the category toolbar (plan 14.3)", () => {
  /** The tabs show only for a list of more than four exams (the list is short otherwise), so these tests use five. */
  const five = () => page([1, 2, 3, 4, 5].map((n) => exam("e" + n, "Exam " + n)), 0, 1);

  it("the list has a visible Exams title, and a short list has no tabs", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": () => page([exam("e1", "First exam")], 0, 1) });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("First exam")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Exams" })).not.toHaveClass("sr-only");
    expect(screen.queryByRole("group", { name: /^Show exams$/i })).not.toBeInTheDocument();
  });

  it("the tabs are one pill-style segmented control: the pressed one is filled", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": five });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en", route: "/mcq/c/c1?view=live" });

    expect(await screen.findByText("Exam 1")).toBeInTheDocument();
    const group = screen.getByRole("group", { name: /^Show exams$/i });
    expect(group).toHaveClass("rounded-full", "bg-card", "border");
    const live = screen.getByRole("button", { name: "Live" });
    expect(live).toHaveClass("bg-action", "text-on-action");
    const all = screen.getByRole("button", { name: "All" });
    expect(all).toHaveClass("text-muted");
    expect(all).not.toHaveClass("bg-action");
  });

  it("the switch sits beside the Exams title, and only shows on a category with subcategories", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": five });
    const { unmount } = renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("Exam 1")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Include exams in subcategories" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /^Show exams$/i })).toBeInTheDocument();
    unmount();

    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren={false} />, { locale: "en" });
    expect(await screen.findByText("Exam 1")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /^Show exams$/i })).toBeInTheDocument();
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });
});

describe("the tabs and the list", () => {
  it("the tabs and the switch appear once, and the list is a single list of exams", async () => {
    mockApi({ "GET /api/v1/public/live-exam-categories/c1/exams": () => page([1, 2, 3, 4, 5].map((n) => exam("e" + n, "Exam " + n)), 0, 1) });
    renderWithProviders(<CategoryExams categoryId="c1" door="mcq" hasChildren />, { locale: "en" });

    expect(await screen.findByText("Exam 1")).toBeInTheDocument();
    expect(screen.getAllByRole("switch", { name: "Include exams in subcategories" })).toHaveLength(1);
    expect(screen.getAllByRole("group", { name: /^Show exams$/i })).toHaveLength(1);
    expect(screen.getByText("Exam 1").closest("ul")?.querySelectorAll(":scope > li")).toHaveLength(5);
  });
});

describe("the query keys of the category list (S2.1)", () => {
  it("a different branch setting is a different list, with its own URL", () => {
    expect(catalogKeys.categoryExams("c1", "MCQ", true)).not.toEqual(catalogKeys.categoryExams("c1", "MCQ", false));
    expect(catalogKeys.categoryExams("c1", "MCQ", true)).not.toEqual(catalogKeys.categoryExams("c1", "WRITTEN", true));
    expect(categoryExamsUrl("c1", "MCQ", true, 0)).toContain("branch=true");
    expect(categoryExamsUrl("c1", "MCQ", false, 2)).toContain("branch=false");
    expect(categoryExamsUrl("c1", "MCQ", false, 2)).toContain("page=2");
  });
});
