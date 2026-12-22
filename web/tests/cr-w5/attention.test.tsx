import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { buildAttentionParts, useAttentionParts, useStaffAttention, type AttentionCounts } from "@/lib/api/exam/staff-attention";
import type { ShopAttention } from "@/lib/api/shop/types";
import type { Role } from "@/lib/api/exam/types";
import { mockApi, renderWithProviders } from "../helpers";

/** The bookstore switch is read per test. */
const flags = vi.hoisted(() => ({ shop: true }));

vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get shopEnabled() {
    return flags.shop;
  },
}));

const SHOP: ShopAttention = {
  toConfirm: 2,
  toConfirmByPhone: 1,
  toPack: 1,
  toShip: 0,
  refundsDue: 1,
  outOfStock: 3,
  lowStock: 0,
  reviewsPending: 4,
};

/** A say() that shows the key and the count, so the tests read which part is which. */
const sayKeyCount = (key: string, count: number) => `${key}=${count}`;

const NO_COUNTS: AttentionCounts = {};

describe("bookstore counts (F14)", () => {
  it("adds the bookstore parts into the sidebar counts for the Master Admin: orders, stock and reviews", async () => {
    flags.shop = true;
    mockApi({ "GET /api/v1/staff/shop/attention": SHOP });
    function Probe() {
      const counts = useStaffAttention("MASTER_ADMIN");
      return <pre data-testid="counts">{JSON.stringify({ shopOrders: counts.shopOrders, shopStock: counts.shopStock, shopReviews: counts.shopReviews })}</pre>;
    }
    renderWithProviders(<Probe />, { locale: "en" });
    await waitFor(() => expect(screen.getByTestId("counts").textContent).toContain('"shopOrders":4'));
    // toConfirm 2 + toPack 1 + toShip 0 + refundsDue 1 = 4; outOfStock 3 + lowStock 0 = 3; reviewsPending 4.
    expect(JSON.parse(screen.getByTestId("counts").textContent ?? "{}")).toEqual({ shopOrders: 4, shopStock: 3, shopReviews: 4 });
  });

  it("gives an instructor no bookstore counts and never asks for the attention route", async () => {
    flags.shop = true;
    const api = mockApi({ "GET /api/v1/staff/shop/attention": SHOP });
    function Probe({ role }: { role: Role }) {
      const counts = useStaffAttention(role);
      return <pre data-testid="counts">{JSON.stringify({ shopOrders: counts.shopOrders ?? null, shopStock: counts.shopStock ?? null })}</pre>;
    }
    renderWithProviders(<Probe role="INSTRUCTOR" />, { locale: "en" });
    expect(JSON.parse(screen.getByTestId("counts").textContent ?? "{}")).toEqual({ shopOrders: 0, shopStock: 0 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.calls.some((call) => call.path === "/api/v1/staff/shop/attention")).toBe(false);
  });

  it("gives no bookstore counts while the bookstore is off", async () => {
    flags.shop = false;
    const api = mockApi({ "GET /api/v1/staff/shop/attention": SHOP });
    function Probe() {
      const counts = useStaffAttention("SYSTEM_ADMIN");
      return <pre data-testid="counts">{String(counts.shopOrders ?? 0)}</pre>;
    }
    renderWithProviders(<Probe />, { locale: "en" });
    expect(screen.getByTestId("counts").textContent).toBe("0");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.calls.some((call) => call.path === "/api/v1/staff/shop/attention")).toBe(false);
    flags.shop = true;
  });
});

describe("parts of each count (F14)", () => {
  it("lists the bookstore orders as one line per step, with the filter each line opens", () => {
    const parts = buildAttentionParts(NO_COUNTS, SHOP, sayKeyCount);
    expect(parts.shopOrders).toEqual([
      { label: "staffAttention.shopOrders.toConfirm=2", count: 2, href: "/staff/bookstore/orders?status=PLACED" },
      { label: "staffAttention.shopOrders.toConfirmByPhone=1", count: 1, href: "/staff/bookstore/orders?status=PLACED" },
      { label: "staffAttention.shopOrders.toPack=1", count: 1, href: "/staff/bookstore/orders?status=CONFIRMED" },
      { label: "staffAttention.shopOrders.refunds=1", count: 1 },
    ]);
  });

  it("drops zero parts: no ship line, no low-stock line", () => {
    const parts = buildAttentionParts(NO_COUNTS, SHOP, sayKeyCount);
    expect(parts.shopOrders?.some((part) => part.label.includes("toShip"))).toBe(false);
    expect(parts.shopStock).toEqual([{ label: "staffAttention.shopStock.outOfStock=3", count: 3, href: "/staff/bookstore/stock?stock=OUT" }]);
    expect(parts.shopReviews).toEqual([
      { label: "staffAttention.shopReviews.pending=4", count: 4, href: "/staff/bookstore/reviews" },
    ]);
  });

  it("leaves out an item whose parts are all zero", () => {
    const empty: ShopAttention = { toConfirm: 0, toConfirmByPhone: 0, toPack: 0, toShip: 0, refundsDue: 0, outOfStock: 0, lowStock: 0, reviewsPending: 0 };
    expect(buildAttentionParts(NO_COUNTS, empty, sayKeyCount)).toEqual({});
    expect(buildAttentionParts({ submissions: 0, orders: 0 }, undefined, sayKeyCount)).toEqual({});
  });

  it("gives every existing count one part with its existing sentence and no link", () => {
    const parts = buildAttentionParts({ submissions: 5, exams: 2, reviews: 1, orders: 3 }, undefined, sayKeyCount);
    expect(parts.submissions).toEqual([{ label: "common.staffNav.waiting.submissions=5", count: 5 }]);
    expect(parts.exams).toEqual([{ label: "common.staffNav.pendingChanges=2", count: 2 }]);
    expect(parts.reviews).toEqual([{ label: "common.staffNav.pendingReviews=1", count: 1 }]);
    expect(parts.orders).toEqual([{ label: "common.staffNav.waiting.orders=3", count: 3 }]);
    expect(parts.shopOrders).toBeUndefined();
  });

  it("the hook writes the sentences in the page's language, with the singular for a count of one", async () => {
    flags.shop = true;
    mockApi({
      "GET /api/v1/staff/shop/attention": { ...SHOP, toConfirm: 1, toConfirmByPhone: 0, toPack: 0, refundsDue: 0, outOfStock: 0, reviewsPending: 0 },
    });
    function Probe() {
      const parts = useAttentionParts("MASTER_ADMIN", { exams: 2, shopOrders: 1 });
      return (
        <ul>
          {(parts.shopOrders ?? []).map((part) => (
            <li key={part.label}>{part.label}</li>
          ))}
          {(parts.exams ?? []).map((part) => (
            <li key={part.label}>{part.label}</li>
          ))}
        </ul>
      );
    }
    renderWithProviders(<Probe />, { locale: "en" });
    expect(await screen.findByText("1 new order to confirm")).toBeInTheDocument();
    expect(screen.getByText("2 waiting to be published")).toBeInTheDocument();
  });
});
