import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { OfflineSaleForm } from "@/components/shop/admin/offline/offline-sale-form";
import { mockApi, renderWithProviders } from "../helpers";

const base = "/api/v1/staff/shop/offline-sales";

/** A form with one set (list price 750) already added, so the sale is 750 before any whole-sale discount. */
async function renderWithOneSet() {
  const api = mockApi({
    "GET /api/v1/staff/shop/sets": [
      { id: "set1", titleEn: "Law Set", titleBn: "", price: 750, listTotal: 750, save: 0, status: "PUBLISHED", bookIds: [], position: 1 },
    ],
    [`GET ${base}/price`]: { setId: "set1", bookId: null, title: "Law Set", listPrice: 750, stockQty: null, counted: false },
    [`POST ${base}`]: { id: "s9", saleCode: "OFS-000009" },
  });
  renderWithProviders(<OfflineSaleForm />, { locale: "en" });
  await screen.findByRole("option", { name: "Law Set" });
  await userEvent.selectOptions(screen.getByLabelText(/Or pick a set/), "set1");
  await userEvent.click(screen.getByRole("button", { name: "Add Set" }));
  await screen.findAllByRole("button", { name: "Remove" });
  return api;
}

function saleCall(calls: { method: string; path: string; body: unknown }[]) {
  return calls.find((call) => call.method === "POST" && call.path === base);
}

describe("the offline sale form: whole-sale discount (W2)", () => {
  it("takes 10% off 750 to 675 and sends it as a percent", async () => {
    const { calls } = await renderWithOneSet();
    await userEvent.type(screen.getByLabelText("Percent off"), "10");
    expect(screen.getAllByText("৳75.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("৳675.00").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({
      lines: [{ setId: "set1", qty: 1, unitPrice: 750 }],
      saleDiscount: { kind: "PERCENT", value: 10 },
    });
  });

  it("a new total of 700 is a discount of 50", async () => {
    const { calls } = await renderWithOneSet();
    await userEvent.click(screen.getByRole("button", { name: "New total" }));
    await userEvent.type(screen.getByLabelText(/New total for the sale/), "700");
    expect(screen.getAllByText("৳50.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("৳700.00").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({ saleDiscount: { kind: "TOTAL", value: 700 } });
  });

  it("sends no discount and the line prices unchanged when none is typed", async () => {
    const { calls } = await renderWithOneSet();
    expect(screen.getAllByText("৳750.00").length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({ saleDiscount: null, lines: [{ setId: "set1", qty: 1, unitPrice: 750 }] });
  });

  it("refuses a percent above 100 and will not save", async () => {
    const { calls } = await renderWithOneSet();
    await userEvent.type(screen.getByLabelText("Percent off"), "120");
    expect(screen.getByText("Enter a percent from 0.01 to 100.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Sale" })).toBeDisabled();
    expect(saleCall(calls)).toBeUndefined();
  });
});
