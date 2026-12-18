import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/common";
import { useSiteNav, type SiteNavItem } from "@/components/shell/site-menu";
import { StaffNavList } from "@/components/shell/staff-sidebar";
import { staffNavFor } from "@/components/shell/staff-nav";
import { renderWithProviders } from "../helpers";

/** The courses switch is off for this file: the courses are not in any menu (plan section 5, F's switch). */
vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  coursesEnabled: false,
}));

function SiteNavProbe() {
  const items: SiteNavItem[] = useSiteNav();
  return (
    <ul>
      {items.map((item) => (
        <li key={item.label}>{item.label}</li>
      ))}
    </ul>
  );
}

describe("courses switch off", () => {
  it("the public menu has no Courses entry", () => {
    renderWithProviders(<SiteNavProbe />, { locale: "en" });
    expect(screen.queryByText("Courses")).toBeNull();
    // Notices sits in the "More" menu since the header change (12 Dec); the menu itself is still drawn.
    expect(screen.getByText(/^More$/i)).toBeInTheDocument();
  });

  it.each(["MASTER_ADMIN", "SYSTEM_ADMIN", "INSTRUCTOR"] as const)("%s sees no course pages in the staff menu", (role) => {
    renderWithProviders(<StaffNavList items={staffNavFor(role)} />, { locale: "en" });
    expect(screen.queryByRole("link", { name: en.staffNav.courses })).toBeNull();
    expect(screen.queryByRole("link", { name: en.staffNav.courseCategories })).toBeNull();
    expect(screen.queryByRole("link", { name: en.staffNav.courseInstructors })).toBeNull();
  });
});
