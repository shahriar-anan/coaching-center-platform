import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BookEditor } from "@/components/shop/admin/catalog/book-editor";
import type { Me } from "@/lib/api/exam/types";
import type { StaffBook } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const BOOK_ID = "b-1";

/** A complete staff book, as the API returns it. */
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

/** The shop's public info: delivery fields and the review switches. */
const SHOP_INFO = {
  insideFee: 60,
  outsideFee: 120,
  freeFrom: null,
  insideDaysEn: "1 to 2 days",
  insideDaysBn: "১ থেকে ২ দিন",
  outsideDaysEn: "3 to 5 days",
  outsideDaysBn: "৩ থেকে ৫ দিন",
  codEnabled: true,
  codAdvance: false,
  pickupEnabled: false,
  pickupAddressEn: "",
  pickupAddressBn: "",
  pickupHoursEn: "",
  pickupHoursBn: "",
  reviewsEnabled: true,
  reviewsOnCards: false,
  homepageRow: false,
};

function renderEditor(staffBook: StaffBook, user: Me = fixtures.masterAdmin) {
  mockApi({
    [`GET /api/v1/staff/shop/books/${BOOK_ID}`]: staffBook,
    "GET /api/v1/staff/shop/categories": [],
    "GET /api/v1/staff/shop/tags": [],
    "GET /api/v1/staff/shop/writers": [],
    "GET /api/v1/staff/shop/publishers": [],
    "GET /api/v1/public/shop/info": SHOP_INFO,
  });
  renderWithProviders(<BookEditor id={BOOK_ID} />, { user, locale: "en", route: `/staff/bookstore/books/${BOOK_ID}` });
}

describe("book preview", () => {
  it("opens the student book page with the form's title and price, and no reviews tab", async () => {
    renderEditor(book());
    const title = await screen.findByLabelText(/^Title/);
    await waitFor(() => expect(title).toHaveValue("Civil Procedure Notes"));

    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog", { name: "Book page preview" });
    expect(await within(dialog).findByRole("heading", { level: 1, name: "Civil Procedure Notes" })).toBeInTheDocument();
    expect(within(dialog).getAllByText(/400/).length).toBeGreaterThan(0);
    expect(within(dialog).getByRole("tab", { name: "About" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("tab", { name: "Reviews" })).toBeNull();
  });

  it("shows what is typed, the save note, and an inert buy panel", async () => {
    renderEditor(book());
    const title = await screen.findByLabelText(/^Title/);
    await waitFor(() => expect(title).toHaveValue("Civil Procedure Notes"));
    await userEvent.type(title, " Second Part");

    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog", { name: "Book page preview" });
    expect(await within(dialog).findByRole("heading", { level: 1, name: "Civil Procedure Notes Second Part" })).toBeInTheDocument();
    expect(within(dialog).getByText("Save to see a new cover or pictures.")).toBeInTheDocument();
    expect(dialog.querySelector("[inert]")).not.toBeNull();
  });

  it("has no save note when nothing has changed", async () => {
    renderEditor(book());
    const title = await screen.findByLabelText(/^Title/);
    await waitFor(() => expect(title).toHaveValue("Civil Procedure Notes"));

    await userEvent.click(screen.getByRole("button", { name: "Preview" }));
    const dialog = await screen.findByRole("dialog", { name: "Book page preview" });
    await within(dialog).findByRole("heading", { level: 1, name: "Civil Procedure Notes" });
    expect(within(dialog).queryByText("Save to see a new cover or pictures.")).toBeNull();
  });
});
