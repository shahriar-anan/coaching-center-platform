import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { BookPage } from "@/components/shop/store/book-page";
import { apiError, mockApi, renderWithProviders } from "../helpers";
import { inStockBook, outOfStockBook } from "./fixtures";

/**
 * The buy components belong to agent W2. Here they are stand-ins, so the test checks which one the book page shows
 * (and where), not how the cart works.
 */
vi.mock("@/components/shop/buy/add-to-cart", async () => {
  const { createElement } = await import("react");
  return {
    AddToCart: (props: { variant: string }) => createElement("button", { "data-testid": "add-to-cart", "data-variant": props.variant }, "Add to cart"),
  };
});
vi.mock("@/components/shop/buy/notify-me", async () => {
  const { createElement } = await import("react");
  return { NotifyMe: () => createElement("button", { "data-testid": "notify-me" }, "Notify me") };
});
vi.mock("@/components/shop/buy/wishlist-heart", async () => {
  const { createElement } = await import("react");
  return { WishlistHeart: () => createElement("span", { "data-testid": "wishlist" }) };
});
vi.mock("@/components/shop/buy/book-reviews", async () => {
  const { createElement } = await import("react");
  return { BookReviews: () => createElement("section", { "data-testid": "reviews" }) };
});

const related = { boughtTogether: [], byWriter: [], inCategory: [] };

describe("the book page's buy choice", () => {
  it("offers Notify me, and no way to buy, for a book that is out of stock", async () => {
    mockApi({
      [`GET /api/v1/public/shop/books/${outOfStockBook.id}`]: outOfStockBook,
      [`GET /api/v1/public/shop/books/${outOfStockBook.id}/related`]: related,
    });
    renderWithProviders(<BookPage id={outOfStockBook.id} />, { locale: "en" });

    expect((await screen.findAllByTestId("notify-me")).length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId("add-to-cart")).toHaveLength(0);
    expect(screen.getAllByText("Out of stock", { selector: "p" }).length).toBeGreaterThan(0);
  });

  it("offers Add to cart for a book in stock, in the buy row and in the bottom bar", async () => {
    mockApi({
      [`GET /api/v1/public/shop/books/${inStockBook.id}`]: inStockBook,
      [`GET /api/v1/public/shop/books/${inStockBook.id}/related`]: related,
    });
    renderWithProviders(<BookPage id={inStockBook.id} />, { locale: "en" });

    await waitFor(() => expect(screen.getAllByTestId("add-to-cart").length).toBeGreaterThan(0));
    const variants = screen.getAllByTestId("add-to-cart").map((node) => node.getAttribute("data-variant"));
    expect(variants).toEqual(expect.arrayContaining(["row", "bar"]));
    expect(screen.queryAllByTestId("notify-me")).toHaveLength(0);
  });

  it("says the book cannot be found for a missing book, and does not show an error", async () => {
    mockApi({
      [`GET /api/v1/public/shop/books/${inStockBook.id}`]: apiError(404, "RESOURCE_NOT_FOUND", "Resource not found."),
      [`GET /api/v1/public/shop/books/${inStockBook.id}/related`]: related,
    });
    renderWithProviders(<BookPage id={inStockBook.id} />, { locale: "en" });

    expect(await screen.findByText("We Could Not Find This Book")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
