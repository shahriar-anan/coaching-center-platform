import { describe, expect, it } from "vitest";
import bn from "@/i18n/messages/bn/shopStore";
import en from "@/i18n/messages/en/shopStore";

type Tree = { [key: string]: string | Tree };

/** Every path to a string, as "a.b.c". */
function paths(tree: Tree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [inner, text] of paths(value, path)) out.set(inner, text);
  }
  return out;
}

describe("the bookstore's public messages", () => {
  it("have the same keys in English and Bangla", () => {
    const english = [...paths(en as Tree).keys()].sort();
    const bangla = [...paths(bn as Tree).keys()].sort();
    expect(bangla).toEqual(english);
  });

  it("have no empty text, and the same placeholders in both languages", () => {
    const english = paths(en as Tree);
    const bangla = paths(bn as Tree);
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    for (const [path, text] of english) {
      expect(text.trim(), path).not.toBe("");
      expect(placeholders(bangla.get(path) ?? ""), path).toEqual(placeholders(text));
    }
  });
});
