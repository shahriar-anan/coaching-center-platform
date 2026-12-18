import { describe, expect, it } from "vitest";
import { bookParams, filterCount, parseBookFilters } from "@/lib/api/shop/store";

describe("the browse filters in the address", () => {
  it("reads the filters, dropping values the API would refuse", () => {
    const filters = parseBookFilters(
      new URLSearchParams("q=%20CPC%20&category=abc&lang=XX&min=-5&max=300&sale=true&sort=best&own=yes"),
    );
    expect(filters).toEqual({
      q: "CPC",
      category: ["abc"],
      lang: undefined,
      min: undefined,
      max: 300,
      sale: true,
      sort: "BEST",
      own: undefined,
      inStock: undefined,
    });
  });

  it("writes only the filters in use, and reads them back unchanged", () => {
    const address = "q=Code+of+Civil+Procedure&tag=t1&lang=BOTH&min=200&max=500&inStock=true&sort=PRICE_ASC";
    const filters = parseBookFilters(new URLSearchParams(address));
    expect(bookParams(filters).toString()).toBe(address);
    expect(parseBookFilters(bookParams(filters))).toEqual(filters);
  });

  it("reads a repeated value as a list, once each, and writes each back", () => {
    const filters = parseBookFilters(new URLSearchParams("category=a&category=b&category=a&writer=w1&publisher=%20Alpha%20"));
    expect(filters.category).toEqual(["a", "b"]);
    expect(filters.writer).toEqual(["w1"]);
    expect(filters.publisher).toEqual(["Alpha"]);
    expect(bookParams(filters).toString()).toBe("category=a&category=b&writer=w1&publisher=Alpha");
    expect(filterCount(filters)).toBe(4);
  });

  it("leaves out empty values and the page", () => {
    expect(bookParams({ q: "   ", category: [], inStock: false, sale: true }).toString()).toBe("sale=true");
  });

  it("counts the filters in use, the search text included", () => {
    expect(filterCount({})).toBe(0);
    expect(filterCount({ q: "cpc", max: 300, sale: true, inStock: false })).toBe(3);
  });
});
