import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { StudentShell } from "@/components/shell/student-shell";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

// The phone bottom tab bar is gone (18 Dec); the unread count sits on the header bell.
describe("student notices badge on the header bell (F1)", () => {
  it("shows the unread count on the bell", async () => {
    mockApi({ "GET /api/v1/me/notices/unread-count": { count: 3 } });
    renderWithProviders(
      <StudentShell>
        <p>পাতা</p>
      </StudentShell>,
      { user: fixtures.student, route: "/" },
    );
    await waitFor(() => expect(screen.getAllByRole("button", { name: /৩/ }).length).toBeGreaterThan(0));
  });

  it("shows no badge when nothing is unread", async () => {
    mockApi({ "GET /api/v1/me/notices/unread-count": { count: 0 } });
    renderWithProviders(
      <StudentShell>
        <p>পাতা</p>
      </StudentShell>,
      { user: fixtures.student, route: "/" },
    );
    await screen.findByText("পাতা");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByRole("button", { name: /[০-৯]/ })).toBeNull();
  });
});
