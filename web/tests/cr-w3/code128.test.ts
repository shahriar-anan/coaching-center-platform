import { describe, expect, it } from "vitest";
import { CODE128_PATTERNS, code128Bars, code128Svg, isCode128B } from "@/components/shop/admin/print/code128";

const widthsOf = (pattern: string) => [...pattern].map(Number);

describe("Code 128 symbol table", () => {
  it("every symbol is six widths of 11 modules, and the stop is seven widths of 13", () => {
    expect(CODE128_PATTERNS.symbols).toHaveLength(106);
    for (const pattern of CODE128_PATTERNS.symbols) {
      expect(pattern).toMatch(/^[1-4]{6}$/);
      expect(widthsOf(pattern).reduce((sum, width) => sum + width, 0)).toBe(11);
    }
    expect(CODE128_PATTERNS.stop).toBe("2331112");
    expect(widthsOf(CODE128_PATTERNS.stop).reduce((sum, width) => sum + width, 0)).toBe(13);
  });

  it("no two symbols share a pattern", () => {
    expect(new Set(CODE128_PATTERNS.symbols).size).toBe(CODE128_PATTERNS.symbols.length);
  });
});

describe("code128Bars and code128Svg", () => {
  // OFS-000042 is 10 characters: start (11) + 10 × 11 + check (11) + stop (13) = 145 modules.
  // Its check symbol: 104 + 1·47 + 2·38 + 3·51 + 4·13 + 5·16 + 6·16 + 7·16 + 8·16 + 9·20 + 10·18 = 1208; 1208 mod 103 = 75.
  it("the code OFS-000042 is 145 modules wide, the start and stop bars sit at the edges", () => {
    const { bars, modules } = code128Bars("OFS-000042");
    expect(modules).toBe(145);
    expect(bars[0]).toEqual({ x: 0, width: 2 });
    const last = bars[bars.length - 1];
    expect(last.x + last.width).toBe(145);
  });

  it("the check symbol of OFS-000042 is 75", () => {
    const { bars } = code128Bars("OFS-000042");
    // 12 symbols of 3 bars each (start, 10 characters, check) then the stop's 4 bars. The check symbol is the 12th symbol.
    const checkBars = bars.slice(33, 36);
    const checkWidths = checkBars.map((bar) => bar.width);
    const expected = widthsOf(CODE128_PATTERNS.symbols[75]).filter((_, index) => index % 2 === 0);
    expect(checkWidths).toEqual(expected);
  });

  it("the SVG is as wide as the code and draws one rectangle per bar", () => {
    const svg = code128Svg("OFS-000042");
    expect(svg).toContain('viewBox="0 0 145 100"');
    const rects = svg.match(/<rect /g) ?? [];
    expect(rects).toHaveLength(code128Bars("OFS-000042").bars.length);
    expect(rects).toHaveLength(40);
  });

  it("the module count follows the length: 11 per character plus 24 for start, check and stop", () => {
    for (const text of ["A", "BK-000001", "ORDER 12345"]) {
      expect(code128Bars(text).modules).toBe(11 * (text.length + 2) + 13);
    }
  });

  it("refuses characters set B cannot draw, such as Bangla", () => {
    expect(() => code128Svg("বই-১")).toThrow(RangeError);
  });
});

describe("isCode128B", () => {
  it("accepts printable ASCII and refuses empty text or other characters", () => {
    expect(isCode128B("OFS-000042")).toBe(true);
    expect(isCode128B("")).toBe(false);
    expect(isCode128B("বই")).toBe(false);
  });
});
