import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, LocaleProvider, useLocale } from "@/i18n/locale-context";

/*
 * English by default for students and staff (2 Dec 2026). A visitor who picked a language with the switch keeps it; the switch still
 * changes the page and remembers the choice.
 */

function Probe() {
  const { locale, t, setLocale } = useLocale();
  return (
    <div>
      <p data-testid="locale">{locale}</p>
      <p>{t("accounting.entry.delete")}</p>
      <button onClick={() => setLocale(locale === "bn" ? "en" : "bn")}>switch</button>
    </div>
  );
}

describe("default language", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  it("is English", () => {
    expect(DEFAULT_LOCALE).toBe("en");
  });

  it("starts a first visit in English, and sets the page language to English", () => {
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText("Delete")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("en");
  });

  it("keeps a stored Bangla choice", () => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, "bn");
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText("মুছে ফেলুন")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("bn");
  });

  it("switches to Bangla with the language switch and remembers it", () => {
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    act(() => screen.getByRole("button", { name: "switch" }).click());
    expect(screen.getByText("মুছে ফেলুন")).toBeInTheDocument();
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("bn");
  });
});
