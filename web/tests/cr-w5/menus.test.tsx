import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MaterialsRoute from "@/app/(site)/materials/page";
import { BrowsePage } from "@/components/shop/store/browse-page";
import { StudentShell } from "@/components/shell/student-shell";
import { useSiteNav, type SiteNavItem } from "@/components/shell/site-menu";
import en from "@/i18n/messages/en/shopStore";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

/** The bookstore switch is read per test, so each case can turn it on or off. */
const flags = vi.hoisted(() => ({ shop: false }));

vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get shopEnabled() {
    return flags.shop;
  },
}));

const MATERIALS_API = {
  "GET /api/v1/public/materials/topics": [{ id: "t1", titleEn: "BJS", titleBn: "বিজেএস", count: 1 }],
  "GET /api/v1/public/materials": [
    {
      id: "m1",
      topicId: "t1",
      titleEn: "Civil Procedure notes",
      titleBn: "দেওয়ানি কার্যবিধি নোট",
      descriptionEn: "Short notes for the written paper.",
      descriptionBn: null,
      byteSize: 204800,
      publishedAt: "2026-12-01T04:00:00Z",
    },
  ],
};

/** The hrefs of the main menu's top-level entries, in order (Exam is a group, so its two types are listed as well). */
function menuHrefs(items: SiteNavItem[]): string[] {
  return items.flatMap((item) => {
    if ("href" in item) return [item.href];
    if ("types" in item) return item.types.map((type) => type.href);
    return item.extra.map((link) => link.href);
  });
}

function NavProbe() {
  const items = useSiteNav();
  return <ul data-testid="nav">{menuHrefs(items).map((href) => <li key={href}>{href}</li>)}</ul>;
}

function renderVisitor(route = "/") {
  mockApi({});
  renderWithProviders(
    <StudentShell>
      <p>page</p>
    </StudentShell>,
    { route, locale: "en" },
  );
}

describe("Materials in the main menu (F4)", () => {
  it("with the bookstore on, Materials follows the Bookstore link", () => {
    flags.shop = true;
    renderWithProviders(<NavProbe />, { locale: "en" });
    const hrefs = within(screen.getByTestId("nav"))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(hrefs).toContain("/books");
    expect(hrefs).toContain("/materials");
    expect(hrefs.indexOf("/materials")).toBe(hrefs.indexOf("/books") + 1);
  });

  it("with the bookstore off, Materials is still in the menu and the Bookstore link is not", () => {
    flags.shop = false;
    renderWithProviders(<NavProbe />, { locale: "en" });
    const hrefs = within(screen.getByTestId("nav"))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
    expect(hrefs).toContain("/materials");
    expect(hrefs).not.toContain("/books");
  });

  it("the visitor's top bar links to Materials", () => {
    flags.shop = true;
    renderVisitor("/");
    const links = screen.getAllByRole("link", { name: "Materials" });
    expect(links.map((link) => link.getAttribute("href"))).toContain("/materials");
  });

  it("the phone drawer lists Materials after the Bookstore line", async () => {
    flags.shop = true;
    renderVisitor("/");
    await userEvent.click(await screen.findByRole("button", { name: /^Open Menu$/i }));
    const drawer = await screen.findByRole("dialog", { name: /^Menu$/i });
    const hrefs = within(within(drawer).getByRole("navigation", { name: "Main menu" }))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs.indexOf("/materials")).toBe(hrefs.indexOf("/books") + 1);
  });

  it("a signed-in student's top bar shows Materials after Routine", async () => {
    flags.shop = true;
    mockApi({ "GET /api/v1/me/notices/unread-count": { count: 0 } });
    renderWithProviders(
      <StudentShell>
        <p>page</p>
      </StudentShell>,
      { user: fixtures.student, locale: "en", route: "/results" },
    );
    const bar = await screen.findByRole("navigation", { name: "Student Menu" });
    const links = within(bar).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Dashboard", "My Orders", "Results", "Routine", "Materials"]);
    expect(links[4]).toHaveAttribute("href", "/materials");
  });
});

describe("/materials page (F4)", () => {
  it("renders the Materials page with the bookstore on, without a redirect", async () => {
    flags.shop = true;
    mockApi(MATERIALS_API);
    renderWithProviders(<MaterialsRoute />, { locale: "en", route: "/materials" });
    expect(await screen.findByRole("heading", { level: 2, name: "Civil Procedure notes" })).toBeInTheDocument();
  });
});

describe("bookstore browse, free choice (F4)", () => {
  it("the free choice and its heading read Materials, and the list is the same materials list", async () => {
    flags.shop = true;
    mockApi({
      ...MATERIALS_API,
      "GET /api/v1/public/shop/books": { items: [], total: 0, hasMore: false, page: 0 },
    });
    renderWithProviders(<BrowsePage />, { locale: "en", route: "/books/browse?type=free" });
    expect(en.browse.free).toBe("Materials");
    const choice = await screen.findByRole("button", { name: "Materials" });
    expect(choice).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByRole("heading", { level: 1, name: "Materials" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 2, name: "Civil Procedure notes" })).toBeInTheDocument();
  });
});
