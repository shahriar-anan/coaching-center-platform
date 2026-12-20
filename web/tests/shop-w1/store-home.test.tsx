import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { DeliveryLine } from "@/components/shop/store/delivery-strip";
import { StoreHome } from "@/components/shop/store/store-home";
import type { ShopHome } from "@/lib/api/shop/types";
import { mockApi, renderWithProviders } from "../helpers";
import { delivery, home, saleBook } from "./fixtures";

const shelf = (id: string, titleEn: string, seeAll: string) => ({ id, kind: "NEW" as const, titleEn, titleBn: "নতুন বই", books: [saleBook], seeAll });

function show(over: Partial<ShopHome>, locale: "en" | "bn" = "en") {
  mockApi({ "GET /api/v1/public/shop/home": { ...home, banners: [], ...over } });
  renderWithProviders(<StoreHome />, { locale, route: "/books" });
}

describe("the Library home", () => {
  it("shows the shelves, the delivery panel after the first one, and the way to every book", async () => {
    show({ sections: [shelf("s1", "New Arrivals", "sort=NEWEST"), shelf("s2", "Civil Law", "category=c1")], bookCount: 27 });
    const first = await screen.findByRole("region", { name: "New Arrivals" });
    const second = screen.getByRole("region", { name: "Civil Law" });
    const panel = screen.getByRole("region", { name: "Delivery" });
    expect(first.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(panel.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(second).getByRole("link", { name: /see all/i })).toHaveAttribute("href", "/books/browse?category=c1");
    expect(screen.getByRole("link", { name: "Browse All 27 Books" })).toHaveAttribute("href", "/books/browse");
  });

  it("gives each delivery method its fact and its detail", async () => {
    show({});
    const panel = within(await screen.findByRole("region", { name: "Delivery" }));
    for (const text of ["৳60", "1–2 days", "৳120", "2–4 days", "Pay on Arrival", "Delivery charge paid online first", "Free", delivery.pickupAddressEn, delivery.pickupHoursEn]) {
      expect(panel.getByText(text)).toBeInTheDocument();
    }
    expect(panel.queryByText(/Free delivery over/)).toBeNull();
  });

  it("leaves out the methods that are off and shows the free-delivery amount", async () => {
    show({ info: { ...home.info, codEnabled: false, pickupEnabled: false, freeFrom: 1500 } }, "bn");
    const panel = within(await screen.findByRole("region", { name: "ডেলিভারি" }));
    expect(panel.getAllByRole("term")).toHaveLength(2);
    expect(panel.getByText("৳৬০")).toBeInTheDocument();
    expect(panel.getByText("৳১,৫০০ বা তার বেশির অর্ডারে ডেলিভারি ফ্রি")).toBeInTheDocument();
  });
});

describe("the book page's delivery line", () => {
  it("says the delivery charge is paid first only when it is", () => {
    const { unmount } = renderWithProviders(<DeliveryLine info={delivery} />, { locale: "en" });
    expect(document.body).toHaveTextContent("Cash on Delivery · Delivery charge paid online first");
    unmount();
    renderWithProviders(<DeliveryLine info={{ ...delivery, codAdvance: false }} />, { locale: "en" });
    expect(document.body).not.toHaveTextContent("paid online first");
  });
});
