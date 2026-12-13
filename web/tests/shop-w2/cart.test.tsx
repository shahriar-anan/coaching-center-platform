import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { CartButton } from "@/components/shop/buy/cart-button";
import { addToCart, CART_KEY, MAX_QTY, readCart, useCart } from "@/lib/shop/cart";
import { renderWithProviders } from "../helpers";

beforeEach(() => {
  window.localStorage.clear();
});

function Probe() {
  const { count } = useCart();
  return <p>count {count}</p>;
}

describe("the browser cart (W2)", () => {
  it("adds a copy to a new line, adds to the line already there, and never goes past 20", () => {
    addToCart({ bookId: "b1", qty: 2 });
    addToCart({ bookId: "b1", qty: 3 });
    expect(readCart()).toEqual([{ bookId: "b1", qty: 5 }]);

    addToCart({ bookId: "b1", qty: 30 });
    expect(readCart()).toEqual([{ bookId: "b1", qty: MAX_QTY }]);
  });

  it("takes a change made in another tab through the storage event", () => {
    render(<Probe />);
    expect(screen.getByText("count 0")).toBeInTheDocument();

    act(() => {
      window.localStorage.setItem(CART_KEY, JSON.stringify([{ bookId: "b1", qty: 4 }]));
      window.dispatchEvent(new StorageEvent("storage", { key: CART_KEY }));
    });

    expect(screen.getByText("count 4")).toBeInTheDocument();
  });

  it("shows the header cart button only when the cart holds something, with the number of copies", () => {
    const { unmount } = renderWithProviders(<CartButton />, { locale: "en" });
    expect(screen.queryByRole("link", { name: /Cart/ })).toBeNull();
    unmount();

    window.localStorage.setItem(CART_KEY, JSON.stringify([{ bookId: "b1", qty: 3 }]));
    renderWithProviders(<CartButton />, { locale: "en" });
    expect(screen.getByRole("link", { name: "Cart (3)" })).toHaveAttribute("href", "/books/cart");
  });
});
