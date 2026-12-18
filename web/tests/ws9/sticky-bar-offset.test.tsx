import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { StudentShell } from "@/components/shell/student-shell";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

function Page() {
  return (
    <>
      <p>পরীক্ষার তথ্য</p>
      <StickyActionBar>
        <button type="button">পরীক্ষা শুরু করুন</button>
      </StickyActionBar>
    </>
  );
}

describe("StickyActionBar with no student tab bar (FN-2, tab bar removed 18 Dec)", () => {
  it.each(["/exam/1", "/exam/1/sit"])("on %s the bar sits on the bottom edge and the shell publishes no offset", (route) => {
    mockApi({ "GET /api/v1/me/notices/unread-count": { count: 0 } });
    renderWithProviders(
      <StudentShell>
        <Page />
      </StudentShell>,
      { user: fixtures.student, route },
    );
    const surface = screen.getByRole("button", { name: "পরীক্ষা শুরু করুন" }).closest("[data-surface]");
    expect(surface).not.toHaveAttribute("data-tabbar");
    expect((surface as HTMLElement).style.getPropertyValue("--tabbar-h")).toBe("");
    expect(screen.queryByRole("navigation", { name: "নিচের মেনু" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "পরীক্ষা শুরু করুন" }).closest("[data-sticky-bar]")).not.toBeNull();
  });
});
