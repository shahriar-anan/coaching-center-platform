import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StaffOrderDetail } from "@/components/shop/admin/orders/order-detail";
import type { Me } from "@/lib/api/exam/types";
import type { OrderActionKind, StaffOrder } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders, routerState } from "../helpers";

const ORDER_ID = "o-1";

/** The dialogs W2 builds are stubs in this branch; these stand-ins show the props the page passes. */
vi.mock("@/components/shop/admin/money/return-refund-dialog", async () => {
  const React = await import("react");
  return {
    ReturnRefundDialog: (props: { lines: unknown[]; paid: number; refunded: number; allowRestock: boolean }) =>
      React.createElement("div", {
        "data-testid": "return-dialog",
        "data-lines": String(props.lines.length),
        "data-paid": String(props.paid),
        "data-refunded": String(props.refunded),
        "data-restock": String(props.allowRestock),
      }),
  };
});

vi.mock("@/components/shop/admin/money/delete-record-dialog", async () => {
  const React = await import("react");
  return {
    DeleteRecordDialog: (props: { kind: string; onConfirm: (restock: boolean) => Promise<void> }) =>
      React.createElement(
        "div",
        { "data-testid": "delete-dialog", "data-kind": props.kind },
        React.createElement("button", { type: "button", onClick: () => void props.onConfirm(true) }, "Confirm delete stand-in"),
      ),
  };
});

/** The API may list RETURN_REFUND, DELETE and REVERSE_PAYMENT; the web type does not name them yet (reported), so the tests cast. */
function offered(...kinds: string[]): OrderActionKind[] {
  return kinds as OrderActionKind[];
}

/** A delivered online order with two books, one copy of each still out. */
function order(overrides: Partial<StaffOrder> = {}): StaffOrder {
  return {
    id: ORDER_ID,
    orderNo: "BK-000042",
    createdAt: "2026-12-20T05:00:00Z",
    status: "DELIVERED",
    buyerName: "Example Buyer",
    phone: "01700000000",
    district: "Rajshahi",
    deliveryKind: "INSIDE",
    paymentKind: "ONLINE",
    total: 700,
    due: 0,
    itemCount: 3,
    phoneConfirmed: true,
    risky: false,
    lines: [
      { bookId: "b-1", title: "Civil Procedure Notes", unitPrice: 300, listPrice: 300, qty: 2, lineTotal: 600 },
      { bookId: "b-2", title: "Criminal Law Notes", unitPrice: 100, listPrice: 100, qty: 1, lineTotal: 100 },
    ],
    address: { recipientName: "Example Buyer", phone: "01700000000", district: "Rajshahi", area: "Motihar", addressLine: "Road 1" },
    subtotal: 700,
    listTotal: 700,
    deliveryFee: 0,
    paid: 700,
    courier: null,
    events: [{ kind: "CREATED", at: "2026-12-20T05:00:00Z" }],
    nextActions: [],
    cashReceivedAt: null,
    refundAmount: null,
    refundNote: null,
    cancelReason: null,
    buyer: { userId: "u-1", name: "Example Buyer", orders: 1, delivered: 1, returned: 0, cancelled: 0, codBlocked: false },
    returns: [],
    returnable: [
      { bookId: "b-1", title: "Civil Procedure Notes", sold: 2, returned: 0, unitPrice: 300 },
      { bookId: "b-2", title: "Criminal Law Notes", sold: 1, returned: 0, unitPrice: 100 },
    ],
    paidOnline: 700,
    ...overrides,
  };
}

function renderOrder(data: StaffOrder, user: Me = fixtures.masterAdmin) {
  const api = mockApi({
    [`GET /api/v1/staff/shop/orders/${ORDER_ID}`]: data,
    "GET /api/v1/staff/shop/couriers": [],
    [`GET /api/v1/staff/shop/orders/${ORDER_ID}/delete-preview`]: { code: data.orderNo, copies: [], paidUnrefunded: null },
    [`DELETE /api/v1/staff/shop/orders/${ORDER_ID}`]: undefined,
    [`POST /api/v1/staff/shop/orders/${ORDER_ID}/reverse-payment`]: data,
  });
  renderWithProviders(<StaffOrderDetail id={ORDER_ID} />, {
    user,
    locale: "en",
    route: `/staff/bookstore/orders/${ORDER_ID}`,
  });
  return api;
}

describe("order detail actions (client round)", () => {
  beforeEach(() => {
    routerState.push.mockReset();
  });

  it("shows the buttons the API offers and no old Return or Refund button", async () => {
    renderOrder(order({ nextActions: offered("PACK", "RETURN_REFUND", "REVERSE_PAYMENT", "DELETE") }));
    expect(await screen.findByRole("button", { name: "Mark packed" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Return / Refund" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Mark payment as reversed" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Delete order" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Record refund" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark returned" })).not.toBeInTheDocument();
  });

  it("offers no delete when the API does not list it (System Admin)", async () => {
    renderOrder(order({ nextActions: offered("PACK", "RETURN_REFUND") }), fixtures.systemAdmin);
    await screen.findByRole("button", { name: "Return / Refund" });
    expect(screen.queryByRole("button", { name: "Delete order" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark payment as reversed" })).not.toBeInTheDocument();
  });

  it("gives the return dialog the returnable lines, the paid and refunded amounts, and restock on", async () => {
    renderOrder(order({ nextActions: offered("RETURN_REFUND"), refundAmount: 100 }));
    await userEvent.click(await screen.findByRole("button", { name: "Return / Refund" }));
    const dialog = await screen.findByTestId("return-dialog");
    expect(dialog).toHaveAttribute("data-lines", "2");
    expect(dialog).toHaveAttribute("data-paid", "700");
    expect(dialog).toHaveAttribute("data-refunded", "100");
    expect(dialog).toHaveAttribute("data-restock", "true");
  });

  it("opens the return dialog with refund only when nothing is returnable", async () => {
    renderOrder(order({ status: "CANCELLED", nextActions: offered("RETURN_REFUND"), returnable: [] }));
    await userEvent.click(await screen.findByRole("button", { name: "Return / Refund" }));
    expect(await screen.findByTestId("return-dialog")).toHaveAttribute("data-lines", "0");
  });

  it("lists the returns on the order with the copies and the refund", async () => {
    renderOrder(
      order({
        nextActions: [],
        returns: [
          {
            id: "r-1",
            reason: "COURIER_FAILED",
            note: null,
            refundAmount: 250,
            refundMethod: "CASH",
            refundedOn: "2026-12-21",
            byName: "Staff Member",
            at: "2026-12-21T05:00:00Z",
            lines: [{ bookId: "b-1", title: "Civil Procedure Notes", qty: 1, restock: true }],
          },
        ],
      }),
    );
    const panel = (await screen.findByRole("heading", { name: "Returns and Refunds" })).closest("section");
    expect(panel).not.toBeNull();
    const scope = within(panel as HTMLElement);
    expect(scope.getByText("Courier could not deliver")).toBeInTheDocument();
    expect(scope.getByText(/1 copies/)).toBeInTheDocument();
    expect(scope.getByText(/Refund .*250/)).toBeInTheDocument();
  });

  it("Courier slip opens the print page for this order in a new tab", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderOrder(order({ nextActions: [] }));
    await userEvent.click(await screen.findByRole("button", { name: "Courier slip" }));
    expect(open).toHaveBeenCalledWith(`/staff/bookstore/print/slips?orders=${ORDER_ID}`, "_blank");
    open.mockRestore();
  });

  it("after a delete goes to the orders list", async () => {
    const api = renderOrder(order({ nextActions: offered("DELETE") }));
    await userEvent.click(await screen.findByRole("button", { name: "Delete order" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm delete stand-in" }));
    await waitFor(() => expect(routerState.push).toHaveBeenCalledWith("/staff/bookstore/orders"));
    const deleteCall = api.calls.find((call) => call.method === "DELETE");
    expect(deleteCall?.path).toBe(`/api/v1/staff/shop/orders/${ORDER_ID}`);
    expect(deleteCall?.search).toBe("?restock=true");
  });

  it("mark payment as reversed needs a note before it can be sent", async () => {
    const api = renderOrder(order({ nextActions: offered("REVERSE_PAYMENT") }));
    await userEvent.click(await screen.findByRole("button", { name: "Mark payment as reversed" }));
    const confirm = await screen.findByRole("button", { name: "Mark as reversed" });
    expect(confirm).toBeDisabled();

    await userEvent.type(screen.getByRole("textbox"), "   ");
    expect(confirm).toBeDisabled();

    await userEvent.clear(screen.getByRole("textbox"));
    await userEvent.type(screen.getByRole("textbox"), "SSLCommerz paid it back to the card");
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);

    await waitFor(() => {
      const post = api.calls.find((call) => call.method === "POST" && call.path.endsWith("/reverse-payment"));
      expect(post?.body).toEqual({ note: "SSLCommerz paid it back to the card" });
    });
  });
});
