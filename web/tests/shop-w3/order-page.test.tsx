import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { StaffOrderDetail } from "@/components/shop/admin/orders/order-detail";
import type { OrderActionKind } from "@/lib/api/shop/types";
import { apiError, fixtures, mockApi, renderWithProviders } from "../helpers";
import { courier, staffOrder } from "./fixtures";

const ORDER_PATH = "/api/v1/staff/shop/orders/o-1";
const ACTION_PATH = "/api/v1/staff/shop/orders/o-1/action";

function renderOrder(nextActions: OrderActionKind[], action?: () => unknown) {
  const calls = mockApi({
    [`GET ${ORDER_PATH}`]: staffOrder({ nextActions }),
    "GET /api/v1/staff/shop/couriers": [courier],
    [`POST ${ACTION_PATH}`]: action ?? (() => staffOrder({ nextActions })),
  });
  renderWithProviders(<StaffOrderDetail id="o-1" />, { user: fixtures.masterAdmin, locale: "en" });
  return calls;
}

describe("staff order page: next steps", () => {
  it("offers only the steps the API lists in nextActions", async () => {
    renderOrder(["CONFIRM", "CANCEL", "NOTE"]);

    expect(await screen.findByRole("button", { name: "Confirm order" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel order" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add note" })).toBeInTheDocument();
    // Not in nextActions, so no button, even though the page knows the step.
    expect(screen.queryByRole("button", { name: "Mark shipped" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Record refund" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark delivered" })).toBeNull();
  });

  it("shows the empty next-step line when the API lists none", async () => {
    renderOrder([]);
    expect(await screen.findByText("No step is open for this order now.")).toBeInTheDocument();
  });
});

describe("staff order page: the SHIP dialog", () => {
  it("needs a courier before the shipped step can be sent", async () => {
    const user = userEvent.setup();
    const calls = renderOrder(["SHIP"]);

    await user.click(await screen.findByRole("button", { name: "Mark shipped" }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Mark shipped" });
    expect(confirm).toBeDisabled();

    await user.selectOptions(within(dialog).getByLabelText(/^Courier/), "c-1");
    expect(within(dialog).getByRole("button", { name: "Mark shipped" })).toBeEnabled();

    await user.click(within(dialog).getByRole("button", { name: "Mark shipped" }));
    const sent = calls.calls.find((call) => call.method === "POST" && call.path === ACTION_PATH);
    expect(sent?.body).toMatchObject({ kind: "SHIP", courierId: "c-1" });
  });
});

describe("staff order page: refusals", () => {
  it("shows the shopErrors words when the API refuses a step", async () => {
    const user = userEvent.setup();
    renderOrder(["CONFIRM"], () => apiError(409, "SHOP_REFUSED", "shopErrors.statusStep"));

    await user.click(await screen.findByRole("button", { name: "Confirm order" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Confirm" }));

    expect(
      await within(dialog).findByText("The order has moved on since this page was loaded. Reload and try again."),
    ).toBeInTheDocument();
  });
});
