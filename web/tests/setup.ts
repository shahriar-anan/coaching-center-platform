import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { routerState } from "./helpers/router";

if (typeof URL.createObjectURL !== "function") {
  URL.createObjectURL = () => "blob:test";
}
if (typeof URL.revokeObjectURL !== "function") {
  URL.revokeObjectURL = () => undefined;
}

/** jsdom has no ResizeObserver (the book shelves use it to show their arrows), so give it one that never fires. */
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

/** Every component sees the same router; `tests/helpers/router.ts` holds its state. */
vi.mock("next/navigation", () => ({
  useRouter: () => routerState,
  usePathname: () => routerState.pathname,
  useSearchParams: () => new URLSearchParams(routerState.search),
  useParams: () => ({}),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
