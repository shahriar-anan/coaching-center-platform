import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StudentShell } from "@/components/shell/student-shell";
import { ComingSoonPage, type ComingSoonKey } from "@/app/(site)/_components/coming-soon-page";
import { mockApi, renderWithProviders } from "../helpers";

const PAGES: { key: ComingSoonKey; href: string; bn: string; en: string }[] = [
  { key: "publications", href: "/publications", bn: "প্রকাশনা", en: "Publications" },
  { key: "blog", href: "/blog", bn: "ব্লগ ও কেস স্টাডি", en: "Blog & Case Study" },
  { key: "media", href: "/media", bn: "মিডিয়া", en: "Media" },
  { key: "resources", href: "/resources", bn: "রিসোর্স", en: "Resources" },
  { key: "materials", href: "/materials", bn: "ম্যাটেরিয়ালস", en: "Materials" },
];

/** Of the five, only Materials and Blog are on the menu (Blog inside "More" since 12 Dec); the other three are off it (D2). */
const ON_MENU = PAGES.filter((page) => page.key === "materials" || page.key === "blog");
const OFF_MENU = PAGES.filter((page) => !ON_MENU.includes(page));

describe("landing menu: coming-soon pages", () => {
  it.each(PAGES)("$key shows its own title, a coming-soon message and a way home", ({ key, bn }) => {
    renderWithProviders(<ComingSoonPage page={key} />);
    expect(screen.getByRole("heading", { level: 1, name: bn })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "শীঘ্রই আসছে" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "হোম পাতায় ফিরে যান" })).toHaveAttribute("href", "/");
  });

  it("is written in English when the language is English", () => {
    renderWithProviders(<ComingSoonPage page="blog" />, { locale: "en" });
    expect(screen.getByRole("heading", { level: 1, name: /^Blog & Case Study$/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Coming Soon" })).toBeInTheDocument();
  });

  it("Materials and Blog are on the landing menu, each with its own page; the other three are not", async () => {
    mockApi({});
    renderWithProviders(
      <StudentShell>
        <p>পাতা</p>
      </StudentShell>,
      { route: "/" },
    );
    const menu = await screen.findByRole("navigation", { name: "মূল মেনু" });
    expect(within(menu).getByRole("link", { name: "ম্যাটেরিয়ালস" })).toHaveAttribute("href", "/materials");
    await userEvent.click(within(menu).getByRole("button", { name: /আরও/i }));
    expect(await screen.findByRole("link", { name: /^ব্লগ ও কেস স্টাডি$/i })).toHaveAttribute("href", "/blog");
    for (const page of OFF_MENU) {
      expect(screen.queryByRole("link", { name: page.bn })).not.toBeInTheDocument();
    }
  });
});
