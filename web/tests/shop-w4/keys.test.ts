import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { it, expect } from "vitest";
import en from "@/i18n/messages/en";

const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));

it("every literal message key used by the shop exists", () => {
  const missing: string[] = [];
  for (const file of files("src")) {
    if (!/\.tsx?$/.test(file) || file.includes("messages")) continue;
    for (const m of readFileSync(file, "utf8").matchAll(/["'`](shop[A-Za-z]*(?:\.[A-Za-z0-9_]+)+)["'`]/g)) {
      const value = m[1].split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], en);
      if (value === undefined) missing.push(`${file}: ${m[1]}`);
    }
  }
  expect(missing).toEqual([]);
});
