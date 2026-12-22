import { afterEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StudentShell } from "@/components/shell/student-shell";
import { mockApi, renderWithProviders } from "../helpers";

/**
 * The entries of the main menu, in order (the client's list of 12 Dec). Exam is two exam types, so no entry is "Exam" itself;
 * Notices and Blog sit under Extra. The suite runs with the offline switch on, so the Admission form is there. Materials and
 * Blog open a coming-soon page; Publications, Media and Resources are off the menu.
 */
const ENTRIES = [
  { label: "MCQ", href: "/mcq" },
  { label: "Written", href: "/written" },
  { label: "Packages", href: "/packages" },
  { label: "Admission Form", href: "/admission" },
  { label: "Materials", href: "/materials" },
  { label: "Notice Board", href: "/notice-board" },
  { label: "Blog & Case Study", href: "/blog" },
  { label: "Success Stories", href: "/success-stories" },
];

function renderVisitor(route = "/") {
  mockApi({});
  renderWithProviders(
    <StudentShell>
      <p>page</p>
    </StudentShell>,
    { route, locale: "en" },
  );
}

/** Opens the phone drawer and returns it. */
async function openDrawer() {
  await userEvent.click(await screen.findByRole("button", { name: /^Open Menu$/i }));
  return screen.findByRole("dialog", { name: /^Menu$/i });
}

describe("main menu", () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    window.localStorage.removeItem("theme");
  });

  it("the phone Menu opens a drawer that lists the entries, with Exam split into MCQ and Written and a More group", async () => {
    renderVisitor();
    const drawer = await openDrawer();
    const nav = within(drawer).getByRole("navigation", { name: "Main menu" });
    expect(within(nav).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual(
      ENTRIES.map((entry) => [entry.label, entry.href]),
    );
    expect(within(nav).getByText("More")).toBeInTheDocument();
  });

  it("the drawer starts with log in and sign up, and ends with the language and theme switches", async () => {
    renderVisitor();
    const drawer = await openDrawer();
    expect(within(drawer).getByRole("link", { name: "Log In" })).toHaveAttribute("href", "/login");
    expect(within(drawer).getByRole("link", { name: "Sign Up" })).toHaveAttribute("href", "/register");
    expect(within(drawer).getByRole("button", { name: "বাংলায় দেখুন" })).toBeInTheDocument();
    expect(within(drawer).getByRole("button", { name: "Switch to dark mode" })).toBeInTheDocument();
  });

  it("the theme switch works from the keyboard", async () => {
    renderVisitor();
    const drawer = await openDrawer();
    const theme = within(drawer).getByRole("button", { name: "Switch to dark mode" });
    theme.focus();
    await userEvent.keyboard("{Enter}");
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("a click on an entry closes the drawer", async () => {
    renderVisitor();
    const drawer = await openDrawer();
    await userEvent.click(within(drawer).getByRole("link", { name: "Packages" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /^Menu$/i })).not.toBeInTheDocument());
  });

  it("visitors on an inner page get the same Menu button", async () => {
    renderVisitor("/packages");
    expect(await screen.findByRole("button", { name: /^Open Menu$/i })).toBeInTheDocument();
  });

  it("the desktop Exams button opens a panel with MCQ and Written, and the bar has no link straight to MCQ", async () => {
    renderVisitor();
    const bar = await screen.findByRole("navigation", { name: "Main menu" });
    expect(within(bar).queryByRole("link", { name: "Exams" })).not.toBeInTheDocument();
    expect(within(bar).getAllByRole("link").map((link) => link.getAttribute("href"))).not.toContain("/mcq");

    await userEvent.click(within(bar).getByRole("button", { name: "Exams" }));
    const seeAll = await screen.findAllByRole("link", { name: "See all" });
    expect(seeAll.map((link) => link.getAttribute("href"))).toEqual(["/mcq", "/written"]);
  });

  it("closes on Escape and gives focus back to the Menu button", async () => {
    renderVisitor();
    const trigger = await screen.findByRole("button", { name: /^Open Menu$/i });
    await userEvent.click(trigger);
    await screen.findByRole("dialog", { name: /^Menu$/i });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /^Menu$/i })).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });
});
