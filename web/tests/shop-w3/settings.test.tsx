import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ShopSettingsPage } from "@/components/shop/admin/orders/settings-page";
import { fixtures, mockApi, renderWithProviders } from "../helpers";
import { courier, settingsBody } from "./fixtures";

function renderSettings(user: typeof fixtures.masterAdmin | typeof fixtures.systemAdmin) {
  const calls = mockApi({
    "GET /api/v1/staff/shop/settings": settingsBody,
    "GET /api/v1/staff/shop/couriers": [courier],
    "GET /api/v1/staff/shop/sections": [],
    "PUT /api/v1/staff/shop/settings": (req: { body: unknown }) => req.body as typeof settingsBody,
  });
  renderWithProviders(<ShopSettingsPage />, { user, locale: "en" });
  return calls;
}

describe("staff bookstore settings: who may change them", () => {
  it("is read-only for the System Admin: no save, no courier changes", async () => {
    renderSettings(fixtures.systemAdmin);

    const fee = await screen.findByLabelText("Inside Rajshahi city fee");
    expect(fee).toBeDisabled();
    expect(screen.getByText("Only the Master Admin can change these.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save settings" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add courier" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Turn off" })).toBeNull();
  });

  it("lets the Master Admin change a value and save it", async () => {
    const user = userEvent.setup();
    const calls = renderSettings(fixtures.masterAdmin);

    const fee = await screen.findByLabelText("Inside Rajshahi city fee");
    expect(fee).toBeEnabled();
    await user.clear(fee);
    await user.type(fee, "70");
    await user.click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() => {
      const put = calls.calls.find((call) => call.method === "PUT");
      expect(put?.body).toMatchObject({ insideFee: 70, outsideFee: 120, freeFrom: null, codBlockAfterReturns: 2 });
    });
  });

  it("keeps save off while a fee is not a whole number", async () => {
    const user = userEvent.setup();
    renderSettings(fixtures.masterAdmin);

    const fee = await screen.findByLabelText("Inside Rajshahi city fee");
    await user.clear(fee);
    await user.type(fee, "-5");

    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Check the amounts and counts");
  });
});
