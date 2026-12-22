import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MyBookOrder } from "@/components/shop/buy/order-page";
import type { MyOrder, ShopInfo } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

/** A delivered order with one book; only what the policy test reads is interesting. */
const ORDER: MyOrder = {
  id: "o-1",
  orderNo: "BK-000007",
  createdAt: "2026-12-20T05:00:00Z",
  status: "DELIVERED",
  total: 300,
  due: 0,
  itemCount: 1,
  lines: [{ bookId: "b-1", title: "Civil Procedure Notes", unitPrice: 300, listPrice: 300, qty: 1, lineTotal: 300 }],
  address: { recipientName: "Example Buyer", phone: "01700000000", district: "Rajshahi", area: "Motihar", addressLine: "Road 1" },
  deliveryKind: "INSIDE",
  paymentKind: "ONLINE",
  subtotal: 300,
  listTotal: 300,
  deliveryFee: 0,
  paid: 300,
  timeline: [{ status: "DELIVERED", at: "2026-12-21T05:00:00Z" }],
  canPay: false,
  canCancel: false,
  hasReceipt: false,
};

function info(overrides: Partial<ShopInfo> = {}): ShopInfo {
  return {
    insideFee: 60,
    outsideFee: 120,
    insideDaysEn: "1 to 2 days",
    insideDaysBn: "১ থেকে ২ দিন",
    outsideDaysEn: "3 to 5 days",
    outsideDaysBn: "৩ থেকে ৫ দিন",
    codEnabled: true,
    codAdvance: false,
    pickupEnabled: true,
    pickupAddressEn: "Binodpur Bazar, Motihar",
    pickupAddressBn: "বিনোদপুর বাজার, মোতিহার",
    pickupHoursEn: "10 am to 6 pm",
    pickupHoursBn: "সকাল ১০টা থেকে বিকাল ৬টা",
    reviewsEnabled: false,
    reviewsOnCards: false,
    homepageRow: false,
    ...overrides,
  };
}

function renderPage(shopInfo: ShopInfo, locale: "en" | "bn") {
  mockApi({
    "GET /api/v1/shop/orders/o-1": ORDER,
    "GET /api/v1/public/shop/info": shopInfo,
  });
  renderWithProviders(<MyBookOrder id="o-1" />, { user: fixtures.student, locale, route: "/books/orders/o-1" });
}

describe("student order page: refund policy", () => {
  it("shows the English policy under the order, with its line breaks", async () => {
    renderPage(
      info({ refundPolicyEn: "Keep the books in the sealed cover.\nRefunds take 7 days.", refundPolicyBn: "বাংলা নীতি" }),
      "en",
    );
    expect(await screen.findByRole("heading", { name: "Refund policy" })).toBeInTheDocument();
    const text = screen.getByText(/Keep the books in the sealed cover/);
    expect(text).toHaveClass("whitespace-pre-line");
    expect(text.textContent).toContain("Refunds take 7 days.");
    expect(screen.queryByText("বাংলা নীতি")).not.toBeInTheDocument();
  });

  it("shows the Bangla policy to a reader in Bangla", async () => {
    renderPage(info({ refundPolicyEn: "English policy", refundPolicyBn: "৭ দিনের মধ্যে ফেরত দেওয়া যাবে।" }), "bn");
    expect(await screen.findByText("৭ দিনের মধ্যে ফেরত দেওয়া যাবে।")).toBeInTheDocument();
    expect(screen.queryByText("English policy")).not.toBeInTheDocument();
  });

  it("shows no policy heading when the shop has not written one", async () => {
    renderPage(info(), "en");
    expect((await screen.findAllByText("Civil Procedure Notes")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("heading", { name: "Refund policy" })).not.toBeInTheDocument();
  });
});
