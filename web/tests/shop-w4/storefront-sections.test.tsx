import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SectionsPanel } from "@/components/shop/admin/catalog/storefront-sections";
import type { StaffSection } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const WAITING = "Waiting for a Master Admin to show it";

function section(overrides: Partial<StaffSection> = {}): StaffSection {
  return {
    id: "s-1",
    kind: "NEW",
    titleEn: "Summer shelf",
    titleBn: "গ্রীষ্মের তাক",
    targetId: null,
    bookIds: [],
    maxItems: 8,
    visible: false,
    startsAt: null,
    endsAt: null,
    position: 1,
    ...overrides,
  };
}

describe("storefront sections", () => {
  it("a section saved as hidden shows no waiting note to a System Admin, who can show it too", async () => {
    mockApi({
      "GET /api/v1/staff/shop/sections": [section({ visible: false })],
      "GET /api/v1/staff/shop/categories": [],
      "GET /api/v1/staff/shop/tags": [],
    });
    renderWithProviders(<SectionsPanel />, { user: fixtures.systemAdmin, locale: "en", route: "/staff/bookstore/storefront" });

    expect((await screen.findAllByText("Summer shelf")).length).toBeGreaterThan(0);
    expect(screen.queryByText(WAITING)).not.toBeInTheDocument();
  });

  it("the Master Admin sees a hidden section without the waiting note", async () => {
    mockApi({
      "GET /api/v1/staff/shop/sections": [section({ visible: false })],
      "GET /api/v1/staff/shop/categories": [],
      "GET /api/v1/staff/shop/tags": [],
    });
    renderWithProviders(<SectionsPanel />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/storefront" });

    expect((await screen.findAllByText("Summer shelf")).length).toBeGreaterThan(0);
    expect(screen.queryByText(WAITING)).not.toBeInTheDocument();
  });
});
