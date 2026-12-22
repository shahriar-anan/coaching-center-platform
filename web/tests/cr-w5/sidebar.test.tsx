import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StaffNavList } from "@/components/shell/staff-sidebar";
import { staffNavFor } from "@/components/shell/staff-nav";
import type { AttentionParts } from "@/lib/api/exam/staff-attention";
import { renderWithProviders } from "../helpers";

/** The bookstore switch is on for this file, so the Bookstore group is in the sidebar. */
vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  get shopEnabled() {
    return true;
  },
}));

const ORDER_LINES = ["2 new orders to confirm", "1 to pack", "1 refund to record"];

/** The Orders count, as the shell builds it: three parts, each with its own sentence. */
const PARTS: AttentionParts = {
  shopOrders: [
    { label: ORDER_LINES[0], count: 2, href: "/staff/bookstore/orders?status=PLACED" },
    { label: ORDER_LINES[1], count: 1, href: "/staff/bookstore/orders?status=CONFIRMED" },
    { label: ORDER_LINES[2], count: 1 },
  ],
};

function renderList(props: Partial<Parameters<typeof StaffNavList>[0]> = {}) {
  return renderWithProviders(
    <StaffNavList items={staffNavFor("MASTER_ADMIN")} counts={{ shopOrders: 4 }} parts={PARTS} {...props} />,
    { locale: "en", route: "/staff" },
  );
}

/** The count button of Orders: named by its full sentence, and not inside the Orders link. */
function ordersCount() {
  return screen.getByRole("button", { name: ORDER_LINES.join(", ") });
}

describe("sidebar numbers with explanations (F14)", () => {
  it("hovering the Orders number shows the three part lines", async () => {
    renderList();
    const user = userEvent.setup();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.hover(ordersCount());
    const tooltip = await screen.findByRole("tooltip");
    expect(within(tooltip).getAllByRole("listitem").map((item) => item.textContent)).toEqual(ORDER_LINES);
  });

  it("clicking the Orders number does not navigate: the number is not inside the link", async () => {
    renderList();
    const user = userEvent.setup();
    const link = screen.getByRole("link", { name: "Orders" });
    const count = ordersCount();
    expect(link.contains(count)).toBe(false);
    expect(count.closest("a")).toBeNull();
    await user.click(count);
    expect(link).toHaveAttribute("href", "/staff/bookstore/orders");
    expect(link).not.toHaveAttribute("aria-current");
  });

  it("the explanation closes when the pointer leaves", async () => {
    renderList();
    const user = userEvent.setup();
    await user.hover(ordersCount());
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    await user.unhover(ordersCount());
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("focusing the number opens the explanation, and Escape closes it", async () => {
    renderList();
    const user = userEvent.setup();
    await user.tab();
    while (document.activeElement !== ordersCount() && document.activeElement !== document.body) {
      await user.tab();
    }
    expect(document.activeElement).toBe(ordersCount());
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
  });

  it("the collapsed rail's dot has the same explanation", async () => {
    renderList({ collapsed: true });
    const user = userEvent.setup();
    await user.hover(ordersCount());
    const tooltip = await screen.findByRole("tooltip");
    expect(within(tooltip).getAllByRole("listitem").map((item) => item.textContent)).toEqual(ORDER_LINES);
  });

  it("a count with no parts falls back to its existing sentence", async () => {
    renderList({ counts: { submissions: 3 }, parts: {} });
    expect(screen.getByRole("button", { name: "3 papers waiting to be marked" })).toBeInTheDocument();
  });

  it("a zero count shows no number and no button", () => {
    renderList({ counts: { shopOrders: 0 }, parts: {} });
    expect(screen.queryByRole("button", { name: /new orders|to pack|refund/ })).not.toBeInTheDocument();
  });
});
