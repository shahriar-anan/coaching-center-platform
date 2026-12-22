import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BookEditor } from "@/components/shop/admin/catalog/book-editor";
import type { Me } from "@/lib/api/exam/types";
import type { StaffBook } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const BOOK_ID = "b-1";

/** A complete staff book, as the API returns it (the same shape the shop-w4 editor test uses). */
function book(overrides: Partial<StaffBook> = {}): StaffBook {
  return {
    id: BOOK_ID,
    title: "Civil Procedure Notes",
    subtitle: null,
    writers: "",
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

function renderEditor(staffBook: StaffBook, user: Me) {
  mockApi({
    [`GET /api/v1/staff/shop/books/${BOOK_ID}`]: staffBook,
    "GET /api/v1/staff/shop/categories": [],
    "GET /api/v1/staff/shop/tags": [],
    "GET /api/v1/staff/shop/writers": [],
    "GET /api/v1/staff/shop/publishers": [],
  });
  renderWithProviders(<BookEditor id={BOOK_ID} />, { user, locale: "en", route: `/staff/bookstore/books/${BOOK_ID}` });
}

describe("book action bar", () => {
  it("Save waits for a change, and Publish waits for a save", async () => {
    renderEditor(book(), fixtures.masterAdmin);
    const title = await screen.findByLabelText(/^Title/);
    await waitFor(() => expect(title).toHaveValue("Civil Procedure Notes"));

    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();

    await userEvent.type(title, " 2");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(screen.getByText("Save your changes before you publish.")).toBeInTheDocument();
  });

  it("the bar's Save is the book form's submit button, from outside the form", async () => {
    renderEditor(book(), fixtures.masterAdmin);
    await screen.findByLabelText(/^Title/);
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveAttribute("type", "submit");
    expect(save).toHaveAttribute("form", "book-form");
    expect(document.getElementById("book-form")).not.toContainElement(save);
  });

  it("Delete shows for the Master Admin only", async () => {
    renderEditor(book(), fixtures.masterAdmin);
    await screen.findByLabelText(/^Title/);
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("a System Admin gets no Delete button", async () => {
    renderEditor(book(), fixtures.systemAdmin);
    await screen.findByLabelText(/^Title/);
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  });

  it("a published book offers Hide, not Publish", async () => {
    renderEditor(book({ status: "PUBLISHED" }), fixtures.masterAdmin);
    await screen.findByLabelText(/^Title/);
    expect(screen.getByRole("button", { name: "Hide" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
  });
});
