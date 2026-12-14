import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { CheckoutPage } from "@/components/shop/buy/checkout-page";
import { CART_KEY } from "@/lib/shop/cart";
import { apiError, fixtures, mockApi, renderWithProviders } from "../helpers";
import { quoteFor, savedAddress, shopInfo } from "./fixtures";

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem(CART_KEY, JSON.stringify([{ bookId: "b1", qty: 1 }]));
});

/** The mocked API for checkout: the quote follows the delivery kind asked for, and the order answer is given per test. */
function routes(order: unknown) {
  return mockApi({
    "POST /api/v1/public/shop/quote": ({ body }: { body: unknown }) => quoteFor((body as { deliveryKind: string | null }).deliveryKind),
    "GET /api/v1/public/shop/info": () => shopInfo,
    "GET /api/v1/shop/last-address": () => savedAddress,
    "POST /api/v1/shop/orders": order,
  });
}

function renderCheckout() {
  return renderWithProviders(<CheckoutPage />, { user: fixtures.student, locale: "en" });
}

describe("checkout (W2)", () => {
  it("names the button after the payment: the total online, the advance on cash on delivery, and plain on pickup", async () => {
    routes({});
    renderCheckout();

    // Online, inside Rajshahi city: 560 for the book and 60 for delivery.
    expect(await screen.findByRole("button", { name: "Pay ৳620.00" })).toBeEnabled();

    await userEvent.click(screen.getByRole("radio", { name: /Pay on delivery/ }));
    expect(await screen.findByRole("button", { name: "Pay ৳60.00 and place order" })).toBeEnabled();

    await userEvent.click(screen.getByRole("radio", { name: /Pickup at the centre/ }));
    expect(await screen.findByRole("button", { name: "Place order" })).toBeEnabled();
  });

  it("asks only the name and phone for a pickup, and sends no address", async () => {
    const { calls } = routes({ orderId: "o1", orderNo: "BK-000001" });
    renderCheckout();

    expect(await screen.findByLabelText(/^Area/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /Pickup at the centre/ }));
    expect(screen.queryByLabelText(/^Area/)).toBeNull();
    expect(screen.queryByLabelText(/^House, road and landmark/)).toBeNull();

    await userEvent.click(await screen.findByRole("button", { name: "Place order" }));
    await waitFor(() => expect(calls.some((call) => call.path === "/api/v1/shop/orders")).toBe(true));
    const sent = calls.find((call) => call.path === "/api/v1/shop/orders")?.body as Record<string, unknown>;
    expect(sent).toMatchObject({ deliveryKind: "PICKUP", district: null, area: null, addressLine: null });
    expect(sent.recipientName).toBeTruthy();
    expect(sent.phone).toBeTruthy();
  });

  it("asks the quote again after a price change, and keeps the cart", async () => {
    const { calls } = routes(apiError(409, "SHOP_REFUSED", "shopErrors.priceChanged"));
    renderCheckout();

    const pay = await screen.findByRole("button", { name: "Pay ৳620.00" });
    const quotesBefore = calls.filter((call) => call.path === "/api/v1/public/shop/quote").length;
    await userEvent.click(pay);

    expect(
      await screen.findByText("The total changed while you were checking out. Check the new total, then try again."),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(calls.filter((call) => call.path === "/api/v1/public/shop/quote").length).toBeGreaterThan(quotesBefore),
    );
    expect(JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]")).toEqual([{ bookId: "b1", qty: 1 }]);
  });

  it("keeps the cart when the order is refused", async () => {
    routes(apiError(409, "SHOP_REFUSED", "shopErrors.outOfStock"));
    renderCheckout();

    await userEvent.click(await screen.findByRole("button", { name: "Pay ৳620.00" }));

    expect(await screen.findByText("A book in your cart is out of stock.")).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]")).toEqual([{ bookId: "b1", qty: 1 }]);
  });

  it("clears the cart and says the order waits for payment when the answer is 503", async () => {
    routes(apiError(503, "PAYMENT_GATEWAY_UNAVAILABLE", "The payment gateway is unavailable."));
    renderCheckout();

    await userEvent.click(await screen.findByRole("button", { name: "Pay ৳620.00" }));

    expect(
      await screen.findByText(
        "Your order is saved and waits for payment. You can pay for it from your book orders.",
      ),
    ).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]")).toEqual([]);
  });
});
