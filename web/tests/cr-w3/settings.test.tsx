import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ShopSettingsPage } from "@/components/shop/admin/orders/settings-page";
import type { ShopSettings } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

/** The settings as the API returns them, with the client-round sender and policy fields at their defaults. */
const SETTINGS: ShopSettings = {
  insideFee: 60,
  outsideFee: 120,
  freeFrom: null,
  insideDaysEn: "1 to 2 days",
  insideDaysBn: "১ থেকে ২ দিন",
  outsideDaysEn: "3 to 5 days",
  outsideDaysBn: "৩ থেকে ৫ দিন",
  codEnabled: true,
  codAdvance: false,
  codMaxOpen: 2,
  codBlockAfterReturns: null,
  pickupEnabled: true,
  pickupAddressEn: "Binodpur Bazar, Motihar",
  pickupAddressBn: "বিনোদপুর বাজার, মোতিহার",
  pickupHoursEn: "10 am to 6 pm",
  pickupHoursBn: "সকাল ১০টা থেকে বিকাল ৬টা",
  orderPrefix: "BK",
  invoiceFooterEn: "",
  invoiceFooterBn: "",
  lowStockDefault: 3,
  newDays: 30,
  bestCount: 10,
  studentPriceEnabled: true,
  reviewsEnabled: true,
  reviewsWho: "BUYERS",
  reviewsModeration: "APPROVE_FIRST",
  reviewsText: true,
  reviewsOnCards: false,
  homepageRow: false,
  homepageSectionId: null,
  slipSenderName: "SYMAM LAW Bookstore",
  slipSenderPhone: "",
  slipSenderAddress: "Binodpur Bazar, Motihar, Rajshahi",
  refundPolicyEn: "",
  refundPolicyBn: "",
};

describe("bookstore settings: courier slip sender and refund policy", () => {
  it("sends the five new fields when the settings are saved", async () => {
    const api = mockApi({
      "GET /api/v1/staff/shop/settings": SETTINGS,
      "GET /api/v1/staff/shop/couriers": [],
      "GET /api/v1/staff/shop/sections": [],
      "PUT /api/v1/staff/shop/settings": ({ body }: { body: unknown }) => body,
    });
    renderWithProviders(<ShopSettingsPage />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: "/staff/bookstore/settings",
    });

    const name = await screen.findByLabelText("Shop name");
    await userEvent.clear(name);
    await userEvent.type(name, "Test Bookstore");

    const phone = screen.getByLabelText("Phone");
    await userEvent.type(phone, "01700000001");

    const address = screen.getByLabelText("Address");
    await userEvent.clear(address);
    await userEvent.type(address, "Test Road 1, Rajshahi");

    await userEvent.type(screen.getByLabelText("Refund policy, English"), "Books can be returned within 7 days.");
    await userEvent.type(screen.getByLabelText("Refund policy, Bangla"), "৭ দিনের মধ্যে ফেরত দেওয়া যাবে।");

    await userEvent.click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() => {
      const put = api.calls.find((call) => call.method === "PUT");
      expect(put).toBeDefined();
      expect(put?.body).toMatchObject({
        slipSenderName: "Test Bookstore",
        slipSenderPhone: "01700000001",
        slipSenderAddress: "Test Road 1, Rajshahi",
        refundPolicyEn: "Books can be returned within 7 days.",
        refundPolicyBn: "৭ দিনের মধ্যে ফেরত দেওয়া যাবে।",
      });
    });
  });
});
