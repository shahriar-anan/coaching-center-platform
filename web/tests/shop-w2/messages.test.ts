import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en/shopBuy";
import bn from "@/i18n/messages/bn/shopBuy";
import { DISTRICTS, districtLabel, RAJSHAHI } from "@/components/shop/buy/districts";

/** Every key of a message tree, as dotted paths. */
function paths(tree: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [prefix + key] : paths(value as Record<string, unknown>, `${prefix}${key}.`),
  );
}

describe("the buying messages (W2)", () => {
  it("has the same keys in English and Bangla", () => {
    expect(paths(bn).sort()).toEqual(paths(en).sort());
  });
});

describe("the district list (W2)", () => {
  it("lists the 64 districts, with Rajshahi, and labels them in the reader's language", () => {
    expect(DISTRICTS).toHaveLength(64);
    expect(new Set(DISTRICTS.map((district) => district.en)).size).toBe(64);
    expect(DISTRICTS.some((district) => district.en === RAJSHAHI)).toBe(true);
    expect(districtLabel("Rajshahi", "bn")).toBe("রাজশাহী");
    expect(districtLabel("Rajshahi", "en")).toBe("Rajshahi");
  });
});
