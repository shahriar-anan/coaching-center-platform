import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { StudentShell } from "@/components/shell/student-shell";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const TOP_BAR = "Student Menu";

function renderShell(route: string, user: typeof fixtures.student | null) {
  mockApi({ "GET /api/v1/me/notices/unread-count": { count: 0 } });
  renderWithProviders(
    <StudentShell>
      <p>page</p>
    </StudentShell>,
    { user, locale: "en", route },
  );
}

describe("student top bar (S1.1)", () => {
  it("shows Dashboard, My exams, Results, Routine and Materials to a signed-in student (Phase 4, A2: no MCQ or Written)", async () => {
    renderShell("/results", fixtures.student);
    const bar = await screen.findByRole("navigation", { name: TOP_BAR });
    const links = within(bar).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Dashboard", "My Orders", "Results", "Routine", "Materials"]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/dashboard", "/my-modules", "/results", "/routine", "/materials"]);
    expect(within(bar).queryByRole("link", { name: "MCQ" })).not.toBeInTheDocument();
    expect(within(bar).queryByRole("link", { name: "Written" })).not.toBeInTheDocument();
  });

  it("marks the page the student is on", async () => {
    renderShell("/results", fixtures.student);
    const bar = await screen.findByRole("navigation", { name: TOP_BAR });
    expect(within(bar).getByRole("link", { name: "Results" })).toHaveAttribute("aria-current", "page");
    expect(within(bar).getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("is not shown to a visitor", async () => {
    renderShell("/mcq", null);
    expect(screen.queryByRole("navigation", { name: TOP_BAR })).not.toBeInTheDocument();
  });

  it("puts Wish List in the account menu between My account and Notices (S1.2)", async () => {
    renderShell("/", fixtures.student);
    await userEvent.click(await screen.findByRole("button", { name: /Menu for/ }));
    const items = await screen.findAllByRole("menuitem");
    const names = items.map((item) => item.textContent);
    expect(names.indexOf("Payment history")).toBe(names.indexOf("My Account") + 1);
    expect(names.indexOf("Wish List")).toBe(names.indexOf("Payment history") + 1);
    expect(names.indexOf("Notifications")).toBe(names.indexOf("Wish List") + 1);
    expect(names).toContain("Routine");
    expect(items[names.indexOf("Wish List")]).toHaveAttribute("href", "/wishlist");
  });
});
