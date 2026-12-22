import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StockAdjustDialog } from "@/components/shop/admin/catalog/stock-adjust-dialog";
import type { StaffBookRow } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const ADJUST = "/api/v1/staff/shop/stock/adjust";

const counted: StaffBookRow = {
  id: "b-7",
  title: "Evidence Act Guide",
  writers: "Test Writer",
  categoryId: null,
  status: "PUBLISHED",
  coverUrl: null,
  listPrice: 300,
  price: { price: 300, listPrice: 300, discountPercent: 0, source: "LIST", endsAt: null },
  stockQty: 10,
  manualInStock: false,
  availability: "IN_STOCK",
  lowStockLevel: 3,
  sold30: 0,
  updatedAt: "2026-12-01T00:00:00Z",
};

describe("stock adjust dialog", () => {
  it("sends a negative change with its reason and no note", async () => {
    const api = mockApi({
      [`POST ${ADJUST}`]: { ...counted, stockQty: 8 },
    });
    const onClose = vi.fn();
    renderWithProviders(<StockAdjustDialog book={counted} onClose={onClose} />, {
      user: fixtures.systemAdmin,
      locale: "en",
    });

    await userEvent.type(screen.getByLabelText(/^Copies/), "2");
    await userEvent.selectOptions(screen.getByLabelText(/^Why/), "DAMAGED");
    await userEvent.click(screen.getByRole("button", { name: "Save Change" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const sent = api.calls.find((call) => call.method === "POST" && call.path === ADJUST);
    expect(sent?.body).toEqual({ bookId: "b-7", delta: -2, reason: "DAMAGED", note: null });
  });

  it("refuses a change of zero without calling the server", async () => {
    const api = mockApi({ [`POST ${ADJUST}`]: counted });
    renderWithProviders(<StockAdjustDialog book={counted} onClose={vi.fn()} />, {
      user: fixtures.systemAdmin,
      locale: "en",
    });

    await userEvent.type(screen.getByLabelText(/^Copies/), "0");
    await userEvent.click(screen.getByRole("button", { name: "Save Change" }));

    expect(await screen.findByText("Enter a number of copies, more than zero.")).toBeInTheDocument();
    expect(api.calls.some((call) => call.path === ADJUST)).toBe(false);
  });
});
