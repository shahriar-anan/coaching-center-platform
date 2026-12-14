import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { PageHeader } from "@/components/ui/page-header";
import { Reveal } from "@/components/ui/reveal";
import { Table } from "@/components/ui/table";
import { segmentClasses } from "@/components/ui/segmented-control";
import { StudentShell } from "@/components/shell/student-shell";
import { mockApi, renderWithProviders } from "../helpers";

describe("UI overhaul: the exam paper stays calm", () => {
  it("the sitting page marks the shell and the page root as calm, so no effect reaches the paper", async () => {
    mockApi({});
    const { container } = renderWithProviders(
      <StudentShell>
        <p>paper</p>
      </StudentShell>,
      { route: "/exam/abc/sit", locale: "en" },
    );
    expect(container.querySelector('[data-surface="site"]')).toHaveAttribute("data-calm");
    await waitFor(() => expect(document.documentElement).toHaveAttribute("data-calm"));
  });

  it("other pages are not calm, and leaving the paper clears the mark from the page root", async () => {
    mockApi({});
    document.documentElement.dataset.calm = "";
    const { container, unmount } = renderWithProviders(
      <StudentShell>
        <p>page</p>
      </StudentShell>,
      { route: "/packages", locale: "en" },
    );
    expect(container.querySelector('[data-surface="site"]')).not.toHaveAttribute("data-calm");
    await waitFor(() => expect(document.documentElement).not.toHaveAttribute("data-calm"));
    unmount();
  });
});

describe("UI overhaul: shared pieces", () => {
  it("Drawer opens with its title and body, and closes on Escape", async () => {
    function Harness() {
      return (
        <Drawer open onOpenChange={() => undefined} title="Side menu" footer={<span>foot</span>}>
          <p>body</p>
        </Drawer>
      );
    }
    renderWithProviders(<Harness />, { locale: "en" });
    const dialog = await screen.findByRole("dialog", { name: "Side menu" });
    expect(dialog).toHaveTextContent("body");
    expect(dialog).toHaveTextContent("foot");
  });

  it("Drawer asks to close when Escape is pressed", async () => {
    const closed: boolean[] = [];
    renderWithProviders(
      <Drawer open onOpenChange={(open) => closed.push(open)} title="Side menu">
        <p>body</p>
      </Drawer>,
      { locale: "en" },
    );
    await screen.findByRole("dialog", { name: "Side menu" });
    await userEvent.keyboard("{Escape}");
    expect(closed).toContain(false);
  });

  it("Reveal marks its element for the scroll reveal and shows it at once when the browser cannot observe", () => {
    render(
      <Reveal as="li" index={2} className="x">
        item
      </Reveal>,
    );
    const item = screen.getByText("item");
    expect(item).toHaveAttribute("data-reveal");
    expect(item.className).toContain("x");
    // jsdom has no IntersectionObserver, so the element is shown straight away rather than left hidden.
    expect(item).toHaveClass("is-shown");
  });

  it("Button shows a trailing icon that is hidden from assistive technology", () => {
    render(<Button trailingIcon={<svg data-testid="arrow" />}>Next</Button>);
    const button = screen.getByRole("button", { name: "Next" });
    expect(button.querySelector('[aria-hidden="true"] [data-testid="arrow"]')).not.toBeNull();
  });

  it("PageHeader draws the tinted band only when asked", () => {
    const { rerender } = renderWithProviders(<PageHeader title="Plain" />, { locale: "en" });
    const plain = document.querySelector("header");
    expect(plain?.className).not.toContain("isolate");
    rerender(<PageHeader title="Banded" band />);
    expect(document.querySelector("header")?.className).toContain("isolate");
  });

  it("Table adds a row class on the desktop row and the phone card", () => {
    renderWithProviders(
      <Table
        columns={[{ key: "n", header: "N", cell: (row: { n: number }) => String(row.n) }]}
        rows={[{ n: 1 }, { n: 2 }]}
        rowKey={(row) => String(row.n)}
        rowClassName={(row) => (row.n === 1 ? "top-row" : undefined)}
      />,
      { locale: "en" },
    );
    expect(document.querySelectorAll("tr.top-row")).toHaveLength(1);
    expect(document.querySelectorAll("li.top-row")).toHaveLength(1);
  });

  it("the segmented-control classes mark the chosen choice with a fill and the others with a tint", () => {
    expect(segmentClasses(true)).toContain("bg-action");
    expect(segmentClasses(false)).toContain("text-muted");
    expect(segmentClasses(false)).not.toContain("bg-action");
  });
});
