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
    "GET /api/v1/staff/shop/couriers": [
      { id: "c1", name: "Steadfast", active: true, position: 1 },
      { id: "c2", name: "Retired", active: false, position: 2 },
    ],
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

describe("the offline sale form: courier (W2)", () => {
  async function fillCourier(name: string | null = "Rahim Ali") {
    await userEvent.click(screen.getByRole("switch", { name: /Send by courier/ }));
    if (name !== null) await userEvent.type(screen.getByLabelText(/^Recipient name/), name);
    await userEvent.type(screen.getByLabelText(/^Recipient phone/), "01700000000");
    await userEvent.selectOptions(screen.getByLabelText(/^District/), "Rajshahi");
    await userEvent.type(screen.getByLabelText(/^Address/), "Ward 4, Binodpur");
  }

  it("sends the courier block, with the amount to collect defaulting to the total", async () => {
    const { calls } = await renderWithOneSet();
    await fillCourier();
    await userEvent.selectOptions(screen.getByLabelText(/^Courier/), "c1");
    expect(screen.getByLabelText(/^Amount to collect/)).toHaveValue("750");

    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({
      courier: {
        name: "Rahim Ali",
        phone: "01700000000",
        district: "Rajshahi",
        addressLine: "Ward 4, Binodpur",
        courierId: "c1",
        collectAmount: 750,
      },
    });
  });

  it("sends no courier block when Send by courier is off", async () => {
    const { calls } = await renderWithOneSet();
    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({ courier: null });
  });

  it("follows the discount: the amount to collect is the discounted total", async () => {
    const { calls } = await renderWithOneSet();
    await userEvent.type(screen.getByLabelText("Percent off"), "10");
    await fillCourier();
    expect(screen.getByLabelText(/^Amount to collect/)).toHaveValue("675");
    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    await waitFor(() => expect(saleCall(calls)).toBeDefined());
    expect(saleCall(calls)?.body).toMatchObject({ courier: { collectAmount: 675 } });
  });

  it("asks for the recipient's name and refuses to save without it", async () => {
    const { calls } = await renderWithOneSet();
    await fillCourier(null);
    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    expect((await screen.findAllByText("Fill in this box.")).length).toBeGreaterThan(0);
    expect(saleCall(calls)).toBeUndefined();
  });

  it("refuses an amount to collect above the total", async () => {
    const { calls } = await renderWithOneSet();
    await fillCourier();
    const collect = screen.getByLabelText(/^Amount to collect/);
    await userEvent.clear(collect);
    await userEvent.type(collect, "800");
    await userEvent.click(screen.getByRole("button", { name: "Save Sale" }));
    expect(await screen.findByText("The amount to collect cannot be more than the total.")).toBeInTheDocument();
    expect(saleCall(calls)).toBeUndefined();
  });
});
