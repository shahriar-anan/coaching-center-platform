import { describe, expect, it } from "vitest";
import bn from "@/i18n/messages/bn/shopAdmin";
import en from "@/i18n/messages/en/shopAdmin";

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

describe("staff bookstore copy (shopAdmin)", () => {
  it("has the same keys in Bangla and English", () => {
    expect(keysOf(bn).sort()).toEqual(keysOf(en).sort());
  });

  it("has text in both languages for every key", () => {
    for (const path of keysOf(en)) {
      expect(valueOf(en, path).trim(), `en ${path}`).not.toBe("");
      expect(valueOf(bn, path).trim(), `bn ${path}`).not.toBe("");
    }
  });

  it("uses the agreed Bangla words: order, buyer, courier, stock, refund", () => {
    expect(valueOf(bn, "orders.title")).toBe("অর্ডার");
    expect(valueOf(bn, "customers.title")).toBe("ক্রেতারা");
    expect(valueOf(bn, "orders.columns.buyer")).toBe("ক্রেতা");
    expect(valueOf(bn, "orders.filters.courier")).toBe("কুরিয়ার");
    expect(valueOf(bn, "overview.stock.title")).toBe("স্টক");
    expect(valueOf(bn, "action.REFUND.label")).toContain("রিফান্ড");
  });

  it("never writes পেজ in Bangla (the word for a page is পাতা)", () => {
    for (const path of keysOf(bn)) {
      expect(valueOf(bn, path), path).not.toContain("পেজ");
    }
  });
});
