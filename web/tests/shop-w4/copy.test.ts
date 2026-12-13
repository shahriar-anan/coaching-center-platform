import { describe, expect, it } from "vitest";
import bn from "@/i18n/messages/bn/shopCatalogAdmin";
import en from "@/i18n/messages/en/shopCatalogAdmin";

/** Every key path of a message tree, dotted. */
function keysOf(tree: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return value !== null && typeof value === "object" ? keysOf(value as Record<string, unknown>, path) : [path];
  });
}

function valueOf(tree: Record<string, unknown>, path: string): string {
  return String(path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], tree));
}

describe("shop catalogue admin copy", () => {
  it("has the same keys in Bangla and English", () => {
    expect(keysOf(bn).sort()).toEqual(keysOf(en).sort());
  });

  it("has text in both languages for every key", () => {
    for (const path of keysOf(en)) {
      expect(valueOf(en, path).trim(), `en ${path}`).not.toBe("");
      expect(valueOf(bn, path).trim(), `bn ${path}`).not.toBe("");
    }
  });

  it("uses the agreed Bangla words for the common actions", () => {
    expect(valueOf(bn, "common.save")).toContain("সংরক্ষণ");
    expect(valueOf(bn, "common.cancel")).toBe("বাতিল");
    expect(valueOf(bn, "common.delete")).toBe("মুছুন");
    expect(valueOf(bn, "common.publish")).toContain("প্রকাশ");
    expect(valueOf(bn, "common.hide")).toContain("লুকান");
    expect(valueOf(bn, "reviews.approve")).toContain("অনুমোদন");
  });

  it("uses the agreed Bangla words for the catalogue nouns", () => {
    expect(valueOf(bn, "categories.title")).toBe("ক্যাটাগরি");
    expect(valueOf(bn, "writers.title")).toBe("লেখক");
    expect(valueOf(bn, "stock.adjust")).toContain("স্টক");
    expect(valueOf(bn, "discounts.title")).toBe("ডিসকাউন্ট");
    expect(valueOf(bn, "reviews.title")).toBe("রিভিউ");
  });

  it("never writes পেজ in Bangla (the word for a page is পাতা)", () => {
    for (const path of keysOf(bn)) {
      expect(valueOf(bn, path), path).not.toContain("পেজ");
    }
  });
});
