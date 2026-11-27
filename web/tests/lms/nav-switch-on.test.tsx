import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en/common";
import { useSiteNav, type SiteNavItem } from "@/components/shell/site-menu";
import { StaffNavList } from "@/components/shell/staff-sidebar";
import { staffNavFor } from "@/components/shell/staff-nav";
import { renderWithProviders } from "../helpers";

/** The courses switch is on for this file. */
vi.mock("@/lib/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/config")>()),
  coursesEnabled: true,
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

describe("courses switch on", () => {
  it("the public menu has the Courses entry", () => {
    renderWithProviders(<SiteNavProbe />, { locale: "en" });
    expect(screen.getByText("Courses")).toBeInTheDocument();
  });

  it("the Master Admin sees the course pages, including categories and teachers", () => {
    renderWithProviders(<StaffNavList items={staffNavFor("MASTER_ADMIN")} />, { locale: "en" });
    expect(screen.getByRole("link", { name: en.staffNav.courses })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: en.staffNav.courseCategories })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: en.staffNav.courseInstructors })).toBeInTheDocument();
  });

  it("an Instructor sees the courses, but not the admin-only course pages", () => {
    const items = staffNavFor("INSTRUCTOR");
    expect(items.some((item) => item.key === "courses")).toBe(true);
    expect(items.some((item) => item.key === "courseCategories")).toBe(false);
    expect(items.some((item) => item.key === "courseInstructors")).toBe(false);
  });
});
