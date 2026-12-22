import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfflineSaleDetail } from "@/components/shop/admin/offline/offline-sale-detail";
import type { Me } from "@/lib/api/exam/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const base = "/api/v1/staff/shop/offline-sales";

function sale(overrides: Record<string, unknown> = {}) {
  return {
    id: "s1",
    saleCode: "OFS-000042",
    soldOn: "2026-12-20",
    buyerName: "Rahim",
    buyerPhone: "01700000000",
    paymentMethod: "CASH",
    note: null,
    listTotal: 750,
    total: 675,
    subtotal: 750,
    saleDiscount: 75,
    saleDiscountPercent: 10,
    itemCount: 3,
    createdById: "22222222-2222-2222-2222-222222222222",
    createdByName: "Master Admin",
    createdAt: "2026-12-20T05:00:00Z",
    voidedAt: null,
    voidedByName: null,
    voidReason: null,
    status: "ACTIVE",
    refunded: 0,
    returns: [],
    lines: [
      { id: "line-1", bookId: "b1", setId: null, title: "Civil Procedure", qty: 3, unitPrice: 250, listPrice: 250, lineTotal: 750, returnedQty: 0 },
    ],
    ...overrides,
  };
}

function renderDetail(user: Me, body = sale()) {
  const api = mockApi({
    [`GET ${base}/s1`]: body,
    [`GET ${base}/s1/delete-preview`]: { code: "OFS-000042", copies: [{ bookId: "b1", title: "Civil Procedure", qty: 3 }] },
    [`DELETE ${base}/s1`]: () => null,
  });
  renderWithProviders(<OfflineSaleDetail id="s1" />, { user, locale: "en" });
  return api;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the offline sale detail (W2)", () => {
  it("names the void action Cancel sale and shows the status pill", async () => {
    renderDetail(fixtures.masterAdmin);
    expect(await screen.findByRole("button", { name: "Cancel sale" })).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Void Sale" })).not.toBeInTheDocument();
  });

  it("offers Return / Refund on an active sale", async () => {
    renderDetail(fixtures.systemAdmin);
    expect(await screen.findByRole("button", { name: "Return / Refund" })).toBeInTheDocument();
  });

  it("shows no Delete sale button to the System Admin", async () => {
    renderDetail(fixtures.systemAdmin);
    await screen.findByRole("button", { name: "Cancel sale" });
    expect(screen.queryByRole("button", { name: "Delete sale" })).not.toBeInTheDocument();
  });

  it("shows Delete sale to the Master Admin", async () => {
    renderDetail(fixtures.masterAdmin);
    expect(await screen.findByRole("button", { name: "Delete sale" })).toBeInTheDocument();
  });

  it("shows the courier slip button only when the sale is sent by courier, and opens the slip page", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderDetail(fixtures.systemAdmin, sale({ courier: { name: "Rahim", phone: "01700000000", district: "Rajshahi", addressLine: "Ward 4", collectAmount: 675, courierName: "Steadfast", weightGrams: 900 } }));
    await userEvent.click(await screen.findByRole("button", { name: "Print courier slip" }));
    expect(open).toHaveBeenCalledWith("/staff/bookstore/print/slips?sale=s1", "_blank", "noopener");
  });

  it("has no courier slip button without a courier", async () => {
    renderDetail(fixtures.systemAdmin);
    await screen.findByRole("button", { name: "Cancel sale" });
    expect(screen.queryByRole("button", { name: "Print courier slip" })).not.toBeInTheDocument();
  });

  it("a cancelled sale says so, offers no Cancel sale or Return / Refund, and keeps its returns", async () => {
    renderDetail(
      fixtures.masterAdmin,
      sale({
        status: "CANCELLED",
        voidedAt: "2026-12-21T06:00:00Z",
        voidedByName: "Master Admin",
        voidReason: "Wrong buyer",
      }),
    );
    expect(await screen.findByText(/^Cancelled by Master Admin on .+: Wrong buyer$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel sale" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Return / Refund" })).not.toBeInTheDocument();
  });

  it("lists the returns with their reason and refund, and shows the partly returned pill", async () => {
    renderDetail(
      fixtures.masterAdmin,
      sale({
        status: "PARTLY_RETURNED",
        refunded: 250,
        lines: [{ id: "line-1", bookId: "b1", setId: null, title: "Civil Procedure", qty: 3, unitPrice: 250, listPrice: 250, lineTotal: 750, returnedQty: 1 }],
        returns: [
          {
            id: "r1",
            reason: "CUSTOMER_RETURNED",
            note: null,
            refundAmount: 250,
            refundMethod: "CASH",
            refundedOn: "2026-12-22",
            byName: "Master Admin",
            at: "2026-12-22T05:00:00Z",
            lines: [{ bookId: "b1", title: "Civil Procedure", qty: 1, restock: true }],
          },
        ],
      }),
    );
    expect(await screen.findByText("Partly returned")).toBeInTheDocument();
    expect(screen.getAllByText("Customer returned it").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Returns" })).toBeInTheDocument();
  });

  it("shows the whole-sale discount line with its percent", async () => {
    renderDetail(fixtures.masterAdmin);
    expect(await screen.findByText("Discount on the whole sale (10%)")).toBeInTheDocument();
  });

  it("deletes the sale with the restock choice from the dialog", async () => {
    const { calls } = renderDetail(fixtures.masterAdmin);
    await userEvent.click(await screen.findByRole("button", { name: "Delete sale" }));
    const dialog = await screen.findByRole("dialog");
    const tick = await within(dialog).findByRole("checkbox", { name: "Put the 3 copies back in stock" });
    expect(tick).toBeChecked();
    await userEvent.click(tick);
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete sale" }));
    await waitFor(() => expect(calls.some((call) => call.method === "DELETE")).toBe(true));
    expect(calls.find((call) => call.method === "DELETE")?.search).toBe("?restock=false");
  });
});
