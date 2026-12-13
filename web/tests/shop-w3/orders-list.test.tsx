import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StaffOrdersList } from "@/components/shop/admin/orders/orders-list";
import { fixtures, mockApi, renderWithProviders } from "../helpers";
import { courier, orderRow } from "./fixtures";

// The URL is the page's state: the navigation mock keeps a real search string that updates on replace and re-renders.
const nav = vi.hoisted(() => ({
  pathname: "/staff/bookstore/orders",
  search: "",
  replaced: [] as string[],
  listeners: new Set<() => void>(),
}));

vi.mock("next/navigation", async () => {
  const react = await import("react");
  const subscribe = (listener: () => void) => {
    nav.listeners.add(listener);
    return () => {
      nav.listeners.delete(listener);
    };
  };
  const replace = (url: string) => {
    const [pathname, search = ""] = url.split("?");
    nav.replaced.push(url);
    nav.pathname = pathname || "/";
    nav.search = search;
    nav.listeners.forEach((listener) => listener());
  };
  const router = { replace, push: replace, back: () => undefined, refresh: () => undefined, prefetch: () => undefined };
  return {
    useRouter: () => router,
    usePathname: () => nav.pathname,
    useSearchParams: () => new URLSearchParams(react.useSyncExternalStore(subscribe, () => nav.search)),
    useParams: () => ({}),
    redirect: () => undefined,
    notFound: () => undefined,
  };
});

const ROWS = [orderRow({ id: "o-1", orderNo: "BK-000001" }), orderRow({ id: "o-2", orderNo: "BK-000002", status: "PACKED" })];

/** NEEDS_ACTION is the orders at PLACED or PACKED in these rows; other statuses match exactly. */
function listAnswer(url: URL) {
  const status = url.searchParams.get("status");
  const matches = (row: (typeof ROWS)[number]) =>
    status === "NEEDS_ACTION" ? row.status === "PLACED" || row.status === "PACKED" : row.status === status;
  const items = status && status !== "ALL" ? ROWS.filter(matches) : ROWS;
  return { items, total: items.length, page: 0, hasMore: false, counts: { NEEDS_ACTION: 1, PLACED: 1, PACKED: 1 } };
}

beforeEach(() => {
  nav.search = "";
  nav.replaced = [];
});

describe("staff orders list: filters in the address", () => {
  it("writes a changed filter to the address and sends it to the API", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      "GET /api/v1/staff/shop/orders": ({ url }: { url: URL }) => listAnswer(url),
      "GET /api/v1/staff/shop/couriers": [courier],
    });
    renderWithProviders(<StaffOrdersList />, { user: fixtures.masterAdmin, locale: "en" });

    // The default tab is the orders that need a step, so the first request carries that status.
    await waitFor(() => expect(calls.calls.some((call) => call.search.includes("status=NEEDS_ACTION"))).toBe(true));

    await user.selectOptions(await screen.findByLabelText("Payment"), "COD");

    expect(nav.replaced.at(-1)).toContain("payment=COD");
    await waitFor(() => expect(calls.calls.some((call) => call.search.includes("payment=COD"))).toBe(true));
  });

  it("the All tab drops the status filter from the request", async () => {
    const user = userEvent.setup();
    const calls = mockApi({
      "GET /api/v1/staff/shop/orders": ({ url }: { url: URL }) => listAnswer(url),
      "GET /api/v1/staff/shop/couriers": [courier],
    });
    renderWithProviders(<StaffOrdersList />, { user: fixtures.masterAdmin, locale: "en" });

    await user.click(await screen.findByRole("tab", { name: /^All/ }));

    expect(nav.replaced.at(-1)).toContain("status=ALL");
    await waitFor(() => {
      const last = calls.calls.filter((call) => call.method === "GET" && call.path === "/api/v1/staff/shop/orders").at(-1);
      expect(last?.search).not.toContain("status=");
    });
  });

  it("clears the filters from the address together", async () => {
    const user = userEvent.setup();
    nav.search = "payment=COD&from=2026-12-01";
    mockApi({
      "GET /api/v1/staff/shop/orders": ({ url }: { url: URL }) => listAnswer(url),
      "GET /api/v1/staff/shop/couriers": [courier],
    });
    renderWithProviders(<StaffOrdersList />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/orders?payment=COD&from=2026-12-01" });

    await user.click(await screen.findByRole("button", { name: "Clear all" }));

    const last = nav.replaced.at(-1) ?? "";
    expect(last).not.toContain("payment=");
    expect(last).not.toContain("from=");
  });
});

describe("staff orders list: bulk steps", () => {
  it("shows the ids the API refused, with the reason", async () => {
    const user = userEvent.setup();
    mockApi({
      "GET /api/v1/staff/shop/orders": ({ url }: { url: URL }) => listAnswer(url),
      "GET /api/v1/staff/shop/couriers": [courier],
      "POST /api/v1/staff/shop/orders/bulk": { changed: 1, refused: [{ id: "o-2", key: "statusStep" }] },
    });
    renderWithProviders(<StaffOrdersList />, { user: fixtures.masterAdmin, locale: "en" });

    await user.click((await screen.findAllByLabelText("Select BK-000001"))[0]);
    await user.click((await screen.findAllByLabelText("Select BK-000002"))[0]);
    await user.click(await screen.findByRole("button", { name: "Mark packed" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("1 orders weren't changed:")).toBeInTheDocument();
    expect(
      within(alert).getByText("BK-000002: The order has moved on since this page was loaded. Reload and try again."),
    ).toBeInTheDocument();
  });
});
