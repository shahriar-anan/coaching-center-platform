import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { StockPage } from "@/components/shop/admin/catalog/stock-page";
import { fixtures, mockApi, renderWithProviders, routerState } from "../helpers";

const base = "/api/v1/staff/shop";

function book(overrides: Record<string, unknown> = {}) {
  return {
    id: "b1",
    title: "Civil Procedure",
    writers: "A. Writer",
    categoryId: null,
    status: "PUBLISHED",
    coverUrl: null,
    listPrice: 650,
    price: { amount: 650, list: 650, source: "LIST" },
    stockQty: 12,
    manualInStock: false,
    availability: "IN_STOCK",
    lowStockLevel: 3,
    sold30: 4,
    updatedAt: "2026-12-20T05:00:00Z",
    ...overrides,
  };
}

function setup(rows = [book()]) {
  const api = mockApi({
    [`GET ${base}/books`]: { items: rows, total: rows.length, page: 0, hasMore: false },
    [`GET ${base}/stock/moves`]: { items: [], total: 0, page: 0, hasMore: false },
    [`GET ${base}/stock/low`]: [],
    [`GET ${base}/stock/alerts`]: [],
    [`POST ${base}/stock/adjust`]: () => book(),
  });
  renderWithProviders(<StockPage />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/stock" });
  return api;
}

function adjustCall(calls: { method: string; path: string; body: unknown }[]) {
  return calls.find((call) => call.method === "POST" && call.path === `${base}/stock/adjust`);
}

beforeEach(() => {
  routerState.replace.mockReset();
});

describe("the stock page (W2)", () => {
  it("lists every book with its stock and filters with the chips in the address", async () => {
    setup();
    expect((await screen.findAllByText("Civil Procedure"))[0]).toBeInTheDocument();
    expect(screen.getAllByText("12 in stock").length).toBeGreaterThan(0);

    await userEvent.click(screen.getAllByRole("button", { name: "Low" })[0]);
    expect(routerState.replace).toHaveBeenCalledWith("/staff/bookstore/stock?stock=LOW");
  });

  it("the − button opens the dialog with a change of −1 and saves it as a damaged copy", async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole("button", { name: "Take one copy out" }))[0]);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("After this change: 11 copies")).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Why/ })).toHaveValue("DAMAGED");

    await userEvent.click(within(dialog).getByRole("button", { name: "Save Change" }));
    await waitFor(() => expect(adjustCall(calls)).toBeDefined());
    expect(adjustCall(calls)?.body).toMatchObject({ bookId: "b1", delta: -1, reason: "DAMAGED" });
  });

  it("the set-exact-count mode sends the difference as a counting mistake: 12 counted as 9 is −3", async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole("button", { name: "Change Stock" }))[0]);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Set Exact Count" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Copies counted now/ }), "9");
    expect(within(dialog).getByText("Was 12, now 9 (-3)")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Save Change" }));
    await waitFor(() => expect(adjustCall(calls)).toBeDefined());
    expect(adjustCall(calls)?.body).toMatchObject({ delta: -3, reason: "CORRECTION" });
  });

  it("Lost always takes copies out, even with a positive number typed", async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole("button", { name: "Change Stock" }))[0]);
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByRole("combobox", { name: /Why/ }), "LOST");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /^Copies/ }), "2");
    expect(within(dialog).getByText("After this change: 10 copies")).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole("button", { name: "Save Change" }));
    await waitFor(() => expect(adjustCall(calls)).toBeDefined());
    expect(adjustCall(calls)?.body).toMatchObject({ delta: -2, reason: "LOST" });
  });

  it("going below zero is refused and nothing is saved", async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole("button", { name: "Change Stock" }))[0]);
    const dialog = await screen.findByRole("dialog");
    await userEvent.selectOptions(within(dialog).getByRole("combobox", { name: /Why/ }), "DAMAGED");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /^Copies/ }), "13");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save Change" }));
    expect(await within(dialog).findByText("Stock can't go below zero. Only 12 copies are in stock.")).toBeInTheDocument();
    expect(adjustCall(calls)).toBeUndefined();
  });

  it("refuses a set count that is the same as now", async () => {
    const { calls } = setup();
    await userEvent.click((await screen.findAllByRole("button", { name: "Change Stock" }))[0]);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Set Exact Count" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Copies counted now/ }), "12");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save Change" }));
    expect(await within(dialog).findByText("The count is the same as now. There is nothing to save.")).toBeInTheDocument();
    expect(adjustCall(calls)).toBeUndefined();
  });
});
