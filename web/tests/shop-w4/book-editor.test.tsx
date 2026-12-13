import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BookEditor } from "@/components/shop/admin/catalog/book-editor";
import type { StaffBook } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const BOOK_ID = "b-1";

/** A complete staff book, as the API returns it. */
function book(overrides: Partial<StaffBook> = {}): StaffBook {
  return {
    id: BOOK_ID,
    title: "Civil Procedure Notes",
    subtitle: null,
    writers: "Test Writer",
    writerIds: [],
    tagIds: [],
    categoryId: null,
    status: "DRAFT",
    coverUrl: null,
    listPrice: 400,
    price: { price: 400, listPrice: 400, discountPercent: 0, source: "LIST", endsAt: null },
    stockQty: null,
    manualInStock: true,
    availability: "IN_STOCK",
    lowStockLevel: null,
    sold30: 0,
    updatedAt: "2026-12-01T00:00:00Z",
    language: "BN",
    publisher: null,
    edition: null,
    publishedYear: null,
    updatedUpto: null,
    pages: null,
    isbn: null,
    description: null,
    contents: null,
    aliases: null,
    salePrice: null,
    saleStartsAt: null,
    saleEndsAt: null,
    studentPrice: null,
    weightGrams: null,
    own: false,
    images: [],
    sampleUrl: null,
    sampleName: null,
    publishedAt: null,
    createdAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function routes(staffBook: StaffBook) {
  return mockApi({
    [`GET /api/v1/staff/shop/books/${BOOK_ID}`]: staffBook,
    "GET /api/v1/staff/shop/categories": [],
    "GET /api/v1/staff/shop/tags": [],
    "GET /api/v1/staff/shop/writers": [],
    "GET /api/v1/staff/shop/publishers": [],
  });
}

describe("staff book editor", () => {
  it("the shop card preview follows what is typed in the form", async () => {
    routes(book());
    renderWithProviders(<BookEditor id={BOOK_ID} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: `/staff/bookstore/books/${BOOK_ID}`,
    });

    const title = await screen.findByLabelText(/^Title/);
    await waitFor(() => expect(title).toHaveValue("Civil Procedure Notes"));
    await userEvent.clear(title);
    await userEvent.type(title, "Preview Title");

    expect((await screen.findAllByText("Preview Title")).length).toBeGreaterThan(0);
  });

  it("a System Admin cannot change the prices of a published book", async () => {
    routes(book({ status: "PUBLISHED" }));
    renderWithProviders(<BookEditor id={BOOK_ID} />, {
      user: fixtures.systemAdmin,
      locale: "en",
      route: `/staff/bookstore/books/${BOOK_ID}`,
    });

    const listPrice = await screen.findByLabelText(/^List price/);
    expect(listPrice).toBeDisabled();
    expect(screen.getByText("Only the Master Admin can change the prices of a published book.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Student price/)).toBeDisabled();
    // The server refuses any save of a published book without the publish right, so there is no Save button.
    expect(screen.getByText("This book is published, so only the Master Admin can change it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });

  it("the Master Admin can change the prices of a published book", async () => {
    routes(book({ status: "PUBLISHED" }));
    renderWithProviders(<BookEditor id={BOOK_ID} />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: `/staff/bookstore/books/${BOOK_ID}`,
    });

    const listPrice = await screen.findByLabelText(/^List price/);
    expect(listPrice).toBeEnabled();
    expect(screen.getByLabelText(/^Student price/)).toBeEnabled();
  });
});
