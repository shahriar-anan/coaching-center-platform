import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookCard } from "@/components/shop/kit/book-card";
import { BrowsePage } from "@/components/shop/store/browse-page";
import { mockApi, renderWithProviders, routerState } from "../helpers";
import { emptyBookPage, emptyFacets, saleBook } from "./fixtures";

const categories = [{ id: "094c66b8-e5ac-4821-8114-fbc37a50dc81", titleEn: "Civil law", titleBn: "দেওয়ানি আইন", count: 5 }];

describe("a book card on sale", () => {
  it("shows the sale price, the struck list price and the percentage off", () => {
    renderWithProviders(<BookCard book={saleBook} />, { locale: "en" });
    expect(screen.getByText("৳560.00")).toBeInTheDocument();
    expect(screen.getByText("৳650.00")).toBeInTheDocument();
    expect(screen.getByText("13% off")).toBeInTheDocument();
  });

  it("shows no percentage when the price is the list price", () => {
    renderWithProviders(<BookCard book={{ ...saleBook, price: { price: 680, listPrice: 680, discountPercent: 0, source: "LIST" } }} />, {
      locale: "en",
    });
    expect(screen.getByText("৳680.00")).toBeInTheDocument();
    expect(screen.queryByText(/% off/)).toBeNull();
  });
});

describe("the browse page", () => {
  it("offers the close title when a search finds nothing, and searches for it", async () => {
    mockApi({
      "GET /api/v1/public/shop/books": ({ url }: { url: URL }) =>
        url.searchParams.get("sort") === "BEST" ? emptyBookPage() : emptyBookPage("Code of Civil Procedure"),
      "GET /api/v1/public/shop/categories": categories,
    });
    renderWithProviders(<BrowsePage />, { locale: "en", route: "/books/browse?q=cpcc" });

    const suggestion = await screen.findByRole("button", { name: "Did you mean Code of Civil Procedure?" });
    await userEvent.click(suggestion);
    expect(routerState.replace).toHaveBeenCalledWith("/books/browse?q=Code+of+Civil+Procedure", { scroll: false });
  });

  it("moves a subject filter into the address", async () => {
    mockApi({
      "GET /api/v1/public/shop/books": () => ({ ...emptyBookPage(), facets: emptyFacets }),
      "GET /api/v1/public/shop/categories": categories,
    });
    renderWithProviders(<BrowsePage />, { locale: "en", route: "/books/browse" });

    const subject = await screen.findByRole("button", { name: /Civil law/ });
    await userEvent.click(subject);
    expect(routerState.replace).toHaveBeenCalledWith(
      "/books/browse?category=094c66b8-e5ac-4821-8114-fbc37a50dc81",
      { scroll: false },
    );
  });

  it("says one book in English", async () => {
    mockApi({
      "GET /api/v1/public/shop/books": () => ({ ...emptyBookPage(), total: 1, items: [saleBook] }),
      "GET /api/v1/public/shop/categories": [],
    });
    renderWithProviders(<BrowsePage />, { locale: "en", route: "/books/browse" });
    expect(await screen.findByText("1 book")).toBeInTheDocument();
    expect(screen.getByText(saleBook.title)).toBeInTheDocument();
  });

  it("counts in Bangla digits in Bangla", async () => {
    mockApi({
      "GET /api/v1/public/shop/books": () => ({ ...emptyBookPage(), total: 3, items: [saleBook] }),
      "GET /api/v1/public/shop/categories": [],
    });
    renderWithProviders(<BrowsePage />, { locale: "bn", route: "/books/browse" });
    expect(await screen.findByText("৩টি বই")).toBeInTheDocument();
  });
});
