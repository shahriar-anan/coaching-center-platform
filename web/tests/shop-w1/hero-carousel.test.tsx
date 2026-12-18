import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { ADVANCE_MS, HeroCarousel } from "@/components/shop/store/hero-carousel";
import { renderWithProviders } from "../helpers";
import { home } from "./fixtures";

/** A window whose reduced-motion query answers `reduce`. jsdom has no matchMedia of its own. */
function setReducedMotion(reduce: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" ? reduce : false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

function shown(): string | null {
  return ["First banner", "Second banner"].find((title) => screen.queryByAltText(title) !== null) ?? null;
}

describe("the home banner carousel", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("advances to the next banner after 7 seconds when motion is allowed", () => {
    setReducedMotion(false);
    renderWithProviders(<HeroCarousel banners={home.banners} />, { locale: "en" });
    expect(shown()).toBe("First banner");
    act(() => {
      vi.advanceTimersByTime(ADVANCE_MS);
    });
    expect(shown()).toBe("Second banner");
  });

  it("does not advance on its own under reduced motion, and the arrows still work", () => {
    setReducedMotion(true);
    renderWithProviders(<HeroCarousel banners={home.banners} />, { locale: "en" });
    act(() => {
      vi.advanceTimersByTime(ADVANCE_MS * 3);
    });
    expect(shown()).toBe("First banner");
    fireEvent.click(screen.getByRole("button", { name: "Next banner" }));
    expect(shown()).toBe("Second banner");
  });

  it("holds the current banner while the pointer is over it", () => {
    setReducedMotion(false);
    renderWithProviders(<HeroCarousel banners={home.banners} />, { locale: "en" });
    fireEvent.mouseEnter(screen.getByRole("region", { name: "Featured books" }));
    act(() => {
      vi.advanceTimersByTime(ADVANCE_MS * 2);
    });
    expect(shown()).toBe("First banner");
    fireEvent.mouseLeave(screen.getByRole("region", { name: "Featured books" }));
    act(() => {
      vi.advanceTimersByTime(ADVANCE_MS);
    });
    expect(shown()).toBe("Second banner");
  });

  it("shows nothing for an empty list, so the band can show instead", () => {
    setReducedMotion(false);
    const { container } = renderWithProviders(<HeroCarousel banners={[]} />, { locale: "en" });
    expect(container.querySelector("section")).toBeNull();
  });
});

afterEach(() => {
  Reflect.deleteProperty(window, "matchMedia");
});
