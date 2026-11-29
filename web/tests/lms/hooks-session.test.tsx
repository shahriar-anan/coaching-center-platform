import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// The course routes answer differently for a visitor and a signed-in student, so after a page load the queries wait for the
// session to be restored instead of asking without a token (browser check B3-13).
const state = vi.hoisted(() => ({ session: { status: "loading" } as { status: string; user?: { id: string } }, calls: [] as string[] }));
vi.mock("@/lib/auth/session-context", () => ({ useSession: () => ({ session: state.session }) }));
vi.mock("@/lib/api/lms/request", () => ({
  lmsRequest: (path: string) => {
    state.calls.push(path);
    return Promise.resolve({});
  },
}));

import { useLmsCourse, useLmsItem, useLmsOrder } from "@/lib/api/lms/hooks";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe("course queries and the session", () => {
  it("asks nothing while the session is being restored, then asks, and asks again for another viewer", async () => {
    const { rerender } = renderHook(
      () => {
        useLmsCourse("c1");
        useLmsItem("i1");
        useLmsOrder("t1");
      },
      { wrapper },
    );
    await new Promise((done) => setTimeout(done, 20));
    expect(state.calls).toEqual([]);

    state.session = { status: "authenticated", user: { id: "s1" } };
    rerender();
    await waitFor(() => expect(state.calls).toHaveLength(3));

    state.session = { status: "anonymous" };
    rerender();
    await waitFor(() => expect(state.calls).toHaveLength(6));
  });
});
