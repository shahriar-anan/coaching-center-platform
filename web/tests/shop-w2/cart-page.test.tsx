import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { CartPage } from "@/components/shop/buy/cart-page";
import { CART_KEY } from "@/lib/shop/cart";
import { fixtures, mockApi, renderWithProviders } from "../helpers";
import { shopInfo } from "./fixtures";

beforeEach(() => {
  window.localStorage.clear();
});

describe("the cart page (W2)", () => {
  it("shows the server's stock problems, offers to set a short line to what is left, and stops checkout", async () => {
    window.localStorage.setItem(
      CART_KEY,
      JSON.stringify([
        { bookId: "b1", qty: 3 },
        { bookId: "b2", qty: 1 },
        { bookId: "b3", qty: 1 },
      ]),
    );
    const { calls } = mockApi({
      "POST /api/v1/public/shop/quote": () => ({
        lines: [
          { bookId: "b1", title: "Civil Procedure", unitPrice: 560, listPrice: 650, qty: 3, lineTotal: 1680, problem: "NOT_ENOUGH_STOCK", maxQty: 2 },
          { bookId: "b2", title: "Penal Code", unitPrice: 720, listPrice: 720, qty: 1, lineTotal: 720, problem: "GONE", maxQty: null },
          { bookId: "b3", title: "Evidence Act", unitPrice: 300, listPrice: 300, qty: 1, lineTotal: 300, problem: "OUT_OF_STOCK", maxQty: 0 },
        ],
        subtotal: 0,
        listTotal: 0,
        deliveryFee: null,
        freeFrom: null,
        total: 0,
        codAllowed: true,
        pickupAllowed: true,
        codBlockedReason: null,
      }),
      "GET /api/v1/public/shop/info": () => shopInfo,
    });

    renderWithProviders(<CartPage />, { user: fixtures.student, locale: "en" });

    expect(await screen.findByText("Only 2 left")).toBeInTheDocument();
    expect(screen.getByText("No longer sold")).toBeInTheDocument();
    expect(screen.getByText("Out of stock")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check out" })).toBeDisabled();
    expect(screen.getByText("Fix the books marked above before you check out.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Set to 2" }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(CART_KEY) ?? "[]")[0]).toEqual({ bookId: "b1", qty: 2 }));
    expect(calls.filter((call) => call.path === "/api/v1/public/shop/quote").length).toBeGreaterThan(0);
  });
});
