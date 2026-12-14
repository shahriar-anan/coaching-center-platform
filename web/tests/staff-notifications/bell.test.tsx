import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { StaffNotificationBell } from "@/components/staff/notifications/staff-notification-bell";
import { StaffShell } from "@/components/shell/staff-shell";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

describe("the staff header bell", () => {
  it("shows the unread count in its label and as a badge", async () => {
    const api = mockApi({ "GET /api/v1/me/staff-notifications/unread-count": { count: 3 } });
    renderWithProviders(<StaffNotificationBell enabled />, { user: fixtures.masterAdmin, locale: "en", route: "/staff" });

    const bell = await screen.findByRole("button", { name: "Notifications, 3 unread" });
    expect(within(bell).getByText("3")).toBeInTheDocument();
    expect(api.calls.some((call) => call.path === "/api/v1/me/staff-notifications/unread-count")).toBe(true);
  });

  it("shows the plain label, with no badge, when nothing is unread", async () => {
    mockApi({ "GET /api/v1/me/staff-notifications/unread-count": { count: 0 } });
    renderWithProviders(<StaffNotificationBell enabled />, { user: fixtures.systemAdmin, locale: "en", route: "/staff" });

    const bell = await screen.findByRole("button", { name: "Notifications" });
    expect(bell.querySelector("span")).toBeNull();
  });

  it("never asks for the count when it is not enabled", async () => {
    const api = mockApi({ "GET /api/v1/me/staff-notifications/unread-count": { count: 9 } });
    renderWithProviders(<StaffNotificationBell enabled={false} />, { user: fixtures.student, locale: "en", route: "/" });

    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(api.calls.some((call) => call.path.endsWith("/unread-count"))).toBe(false);
  });

  it("previews the latest notifications only once it is opened, with a link to the full list", async () => {
    const api = mockApi({
      "GET /api/v1/me/staff-notifications/unread-count": { count: 1 },
      "GET /api/v1/me/staff-notifications": {
        content: [
          { id: "n1", kind: "BOOK_ORDER_NEW", payload: { orderNo: "BK-000007", amount: 360 }, link: "/staff/bookstore/orders/o1",
            createdAt: "2026-12-14T06:00:00Z", readAt: null, needsAction: true },
        ],
        page: 0,
        totalPages: 1,
      },
    });
    renderWithProviders(<StaffNotificationBell enabled />, { user: fixtures.masterAdmin, locale: "en", route: "/staff" });

    const bell = await screen.findByRole("button", { name: "Notifications, 1 unread" });
    expect(api.calls.some((call) => call.path === "/api/v1/me/staff-notifications")).toBe(false);
    await userEvent.click(bell);

    expect(await screen.findByRole("link", { name: /BK-000007/ })).toHaveAttribute("href", "/staff/bookstore/orders/o1");
    expect(screen.getByRole("link", { name: "See all notifications" })).toHaveAttribute("href", "/staff/notifications");
  });
});

describe("the bell in the staff header", () => {
  it("sits in the header of every staff page, for an instructor too", async () => {
    mockApi({
      "GET /api/v1/me/staff-notifications/unread-count": { count: 2 },
      "GET /api/v1/live-exam-pending-changes": { items: [] },
    });
    renderWithProviders(
      <StaffShell>
        <p>page</p>
      </StaffShell>,
      { user: fixtures.instructor, locale: "en", route: "/staff" },
    );

    expect(await screen.findByRole("button", { name: "Notifications, 2 unread" })).toBeInTheDocument();
  });
});
