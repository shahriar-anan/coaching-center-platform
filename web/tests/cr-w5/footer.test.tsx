import { readFileSync } from "node:fs";
import path from "node:path";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StudentShell } from "@/components/shell/student-shell";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const WEB = path.resolve(__dirname, "../..");
const CSS = readFileSync(path.join(WEB, "src/app/globals.css"), "utf8");
const FOOTER_TSX = readFileSync(path.join(WEB, "src/components/shell/site-footer.tsx"), "utf8");

function renderShell(user: typeof fixtures.student | null = null) {
  mockApi({ "GET /api/v1/me/notices/unread-count": { count: 0 } });
  renderWithProviders(
    <StudentShell>
      <p>page</p>
    </StudentShell>,
    { user, locale: "en", route: "/mcq" },
  );
}

/** The first value of a custom property in the stylesheet, as a hex colour. */
function token(name: string): string {
  const match = CSS.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`no hex value for ${name}`);
  return match[1];
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => {
    const value = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("site footer colour in light mode (F6)", () => {
  it("the footer is on the navy footer colour, not the card colour", async () => {
    renderShell();
    const footer = await screen.findByRole("contentinfo");
    expect(footer).toHaveClass("text-on-footer");
    expect(footer.querySelector(".bg-footer")).not.toBeNull();
    expect(footer.querySelector(".bg-card")).toBeNull();
  });

  it("the footer's text colours are the footer tokens only (no text-text, text-muted or dark: colours inside)", async () => {
    renderShell(fixtures.student);
    const footer = await screen.findByRole("contentinfo");
    const offending = footer.querySelectorAll('[class*="text-text"], [class*="text-muted"], [class*="dark:"], [class*="bg-card"]');
    expect(offending).toHaveLength(0);
  });

  it("the footer uses the dark-background logo, and no light-background logo", async () => {
    renderShell();
    const footer = await screen.findByRole("contentinfo");
    const sources = Array.from(footer.querySelectorAll("img")).map((img) => img.getAttribute("src") ?? "");
    expect(sources.some((src) => src.includes("logo-dark"))).toBe(true);
    expect(sources.some((src) => src.includes("logo-light"))).toBe(false);
  });

  it("the footer tokens exist in the light theme and in the Tailwind theme", () => {
    expect(token("--footer")).toBe("#163a63");
    expect(token("--on-footer")).toBe("#eef3fa");
    expect(CSS).toContain("--color-footer: var(--footer);");
    expect(CSS).toContain("--color-on-footer: var(--on-footer);");
  });

  it("body text on the footer colour reads at least 4.5:1", () => {
    expect(contrast(token("--on-footer"), token("--footer"))).toBeGreaterThanOrEqual(4.5);
  });

  it("the footer's links keep a visible focus ring on navy (not the blue accent)", () => {
    expect(FOOTER_TSX).toContain("focus-visible:outline-on-footer");
    expect(FOOTER_TSX).not.toContain("focus-visible:outline-accent");
  });

  it("the social links sit in the footer on the navy background", async () => {
    renderShell();
    const footer = await screen.findByRole("contentinfo");
    const social = within(footer).getByRole("navigation", { name: "Social media" });
    expect(within(social).getAllByRole("link")).toHaveLength(4);
    expect(social.querySelector(".bg-footer, .bg-on-footer\\/10")).not.toBeNull();
  });
});
