import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AttentionStrip } from "@/components/shell/attention-strip";
import { StaffShell } from "@/components/shell/staff-shell";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

/** The bookstore switch is on for this file. */
vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get shopEnabled() {
    return true;
  },
}));

describe("Needs your attention strip (F14)", () => {
  it("shows the heading and each part, as a link where it opens a filtered list", () => {
    renderWithProviders(
      <AttentionStrip
        parts={[
          { label: "2 new orders to confirm", count: 2, href: "/staff/bookstore/orders?status=PLACED" },
          { label: "1 refund to record", count: 1 },
        ]}
      />,
      { locale: "en" },
    );
    const strip = screen.getByRole("region", { name: "Needs your attention" });
    expect(within(strip).getByRole("link", { name: "2 new orders to confirm" })).toHaveAttribute("href", "/staff/bookstore/orders?status=PLACED");
    expect(within(strip).queryByRole("link", { name: "1 refund to record" })).not.toBeInTheDocument();
    expect(within(strip).getByText("1 refund to record")).toBeInTheDocument();
  });

  it("renders nothing when no part is waiting", () => {
    renderWithProviders(<AttentionStrip parts={[]} />, { locale: "en" });
    expect(screen.queryByRole("region", { name: "Needs your attention" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("on the Orders page the strip shows the bookstore's parts, linked to the filtered orders", async () => {
    mockApi({
      "GET /api/v1/staff/shop/attention": {
        toConfirm: 2,
        toConfirmByPhone: 0,
        toPack: 0,
        toShip: 0,
        refundsDue: 0,
        outOfStock: 0,
        lowStock: 0,
        reviewsPending: 0,
      },
    });
    renderWithProviders(
      <StaffShell>
        <p>orders page</p>
      </StaffShell>,
      { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/orders" },
    );
    const strip = await waitFor(() => screen.getByRole("region", { name: "Needs your attention" }));
    expect(within(strip).getByRole("link", { name: "2 new orders to confirm" })).toHaveAttribute(
      "href",
      "/staff/bookstore/orders?status=PLACED",
    );
  });

  it("on a page whose item has nothing waiting, the strip is not shown", async () => {
    mockApi({
      "GET /api/v1/staff/shop/attention": {
        toConfirm: 2,
        toConfirmByPhone: 0,
        toPack: 0,
        toShip: 0,
        refundsDue: 0,
        outOfStock: 0,
        lowStock: 0,
        reviewsPending: 0,
      },
    });
    renderWithProviders(
      <StaffShell>
        <p>stock page</p>
      </StaffShell>,
      { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/stock" },
    );
    expect(await screen.findByText("stock page")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Needs your attention" })).not.toBeInTheDocument();
  });
});
