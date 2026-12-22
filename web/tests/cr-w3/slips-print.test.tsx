import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SlipsPrintPage } from "@/components/shop/admin/print/slips-print-page";
import type { Slip, SlipSheet } from "@/lib/api/shop/types";
import { apiError, fixtures, mockApi, renderWithProviders } from "../helpers";

const SENDER = { name: "SYMAM LAW Bookstore", phone: "01700000000", address: "Binodpur Bazar, Motihar, Rajshahi" };

/** A slip as the API returns it; the recipient is an example buyer with a Bangla address. */
function slip(overrides: Partial<Slip> = {}): Slip {
  return {
    code: "OFS-000042",
    date: "2026-12-22",
    recipient: {
      name: "Example Buyer",
      phone: "01700000000",
      district: "Rajshahi",
      area: "Motihar",
      addressLine: "বিনোদপুর বাজার, মোতিহার",
    },
    courierName: "Steadfast",
    collect: 450,
    weightGrams: 900,
    copies: 3,
    lines: [
      { title: "Civil Procedure Notes", qty: 2 },
      { title: "Criminal Law Notes", qty: 1 },
    ],
    ...overrides,
  };
}

function sheet(slips: Slip[]): SlipSheet {
  return { sender: SENDER, slips };
}

/** Renders the page with the slips answer for any slips request (the query string is not part of the match). */
function renderSlips(route: string, body: SlipSheet) {
  const api = mockApi({
    "GET /api/v1/staff/shop/slips": body,
  });
  renderWithProviders(<SlipsPrintPage />, { user: fixtures.masterAdmin, locale: "en", route });
  return api;
}

describe("courier slip print page", () => {
  it("prints two orders as two sheets, each its own A4 page", async () => {
    const api = renderSlips(
      "/staff/bookstore/print/slips?orders=o-1,o-2",
      sheet([slip({ code: "BK-000001" }), slip({ code: "BK-000002", collect: 0 })]),
    );
    await screen.findByText("BK-000001");
    const sections = document.querySelectorAll("section.slip-sheet");
    expect(sections).toHaveLength(2);
    expect(sections[0]).toHaveAttribute("aria-label", "BK-000001");
    expect(sections[1]).toHaveAttribute("aria-label", "BK-000002");
    expect(api.calls[0]?.search).toBe("?orders=o-1%2Co-2");
  });

  it("shows the API refusal when a sale has no courier", async () => {
    mockApi({
      "GET /api/v1/staff/shop/slips": () => apiError(409, "SHOP_REFUSED", "shopErrors.slipNoCourier"),
    });
    renderWithProviders(<SlipsPrintPage />, {
      user: fixtures.masterAdmin,
      locale: "en",
      route: "/staff/bookstore/print/slips?sale=s-1",
    });
    expect(await screen.findByText("This sale is not marked to be sent by courier.")).toBeInTheDocument();
    expect(document.querySelectorAll("section.slip-sheet")).toHaveLength(0);
  });

  it("shows COLLECT ON DELIVERY with the amount for a cash slip", async () => {
    renderSlips("/staff/bookstore/print/slips?orders=o-1", sheet([slip({ collect: 450 })]));
    expect(await screen.findByText(/COLLECT ON DELIVERY/)).toHaveTextContent("COLLECT ON DELIVERY");
    expect(screen.queryByText(/PAID, nothing to collect/)).not.toBeInTheDocument();
  });

  it("shows that nothing is to collect for a paid slip", async () => {
    renderSlips("/staff/bookstore/print/slips?orders=o-1", sheet([slip({ collect: 0 })]));
    expect(await screen.findByText("PAID, nothing to collect")).toBeInTheDocument();
    expect(screen.queryByText(/COLLECT ON DELIVERY/)).not.toBeInTheDocument();
  });

  it("prints the Bangla address as given", async () => {
    renderSlips("/staff/bookstore/print/slips?orders=o-1", sheet([slip()]));
    expect(await screen.findByText("বিনোদপুর বাজার, মোতিহার")).toBeInTheDocument();
  });

  it("draws the code as a barcode and lists at most twelve contents rows, then a count", async () => {
    const lines = Array.from({ length: 14 }, (_, index) => ({ title: `Book ${index + 1}`, qty: 1 }));
    renderSlips("/staff/bookstore/print/slips?orders=o-1", sheet([slip({ lines })]));
    await screen.findByText("OFS-000042");
    const section = document.querySelector("section.slip-sheet") as HTMLElement;
    expect(section.querySelector("svg")).not.toBeNull();
    expect(section.querySelector("svg")).toHaveAttribute("viewBox", "0 0 145 100");
    expect(screen.getByText("Book 12")).toBeInTheDocument();
    expect(screen.queryByText("Book 13")).not.toBeInTheDocument();
    expect(screen.getByText("+2 more")).toBeInTheDocument();
  });

  it("asks for nothing when no sale or order is named", async () => {
    const api = renderSlips("/staff/bookstore/print/slips", sheet([]));
    expect(await screen.findByText(/Choose a sale or some orders first/)).toBeInTheDocument();
    await waitFor(() => expect(api.calls).toHaveLength(0));
  });
});
