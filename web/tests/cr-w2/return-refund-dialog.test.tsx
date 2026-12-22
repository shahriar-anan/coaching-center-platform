import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ReturnRefundDialog, type ReturnableLine } from "@/components/shop/admin/money/return-refund-dialog";
import type { ReturnInput } from "@/lib/api/shop/types";
import { todayInDhaka } from "@/lib/api/shop/admin-offline";
import { renderWithProviders } from "../helpers";

const lines: ReturnableLine[] = [
  { key: "l1", lineId: "line-1", title: "Civil Procedure", sold: 3, returned: 0, unitPaid: 250 },
  { key: "l2", lineId: "line-2", title: "Penal Code", sold: 2, returned: 1, unitPaid: 100 },
];

function renderDialog(overrides: Partial<Parameters<typeof ReturnRefundDialog>[0]> = {}) {
  const onSubmit = vi.fn<(input: ReturnInput) => Promise<void>>(async () => undefined);
  const onClose = vi.fn();
  renderWithProviders(
    <ReturnRefundDialog
      open
      onClose={onClose}
      title="Return / Refund"
      lines={lines}
      paid={750}
      refunded={0}
      allowRestock
      onSubmit={onSubmit}
      {...overrides}
    />,
    { locale: "en" },
  );
  return { onSubmit, onClose };
}

/** The "Copies back" box of one line, found by the book's title. */
function copiesBox(title: string) {
  const row = screen.getByText(title).closest("li") as HTMLElement;
  return within(row).getByRole("textbox", { name: /Copies back/ });
}

describe("the return / refund dialog (W2)", () => {
  it("pre-fills the refund from the copies picked, and follows them until an amount is typed", async () => {
    renderDialog();
    const refund = screen.getByRole("textbox", { name: /Refund amount/ });
    expect(refund).toHaveValue("0");

    await userEvent.clear(copiesBox("Civil Procedure"));
    await userEvent.type(copiesBox("Civil Procedure"), "2");
    expect(refund).toHaveValue("500");

    await userEvent.clear(copiesBox("Penal Code"));
    await userEvent.type(copiesBox("Penal Code"), "1");
    expect(refund).toHaveValue("600");

    await userEvent.clear(refund);
    await userEvent.type(refund, "300");
    await userEvent.clear(copiesBox("Civil Procedure"));
    await userEvent.type(copiesBox("Civil Procedure"), "3");
    expect(refund).toHaveValue("300");
  });

  it("caps the pre-filled refund at what is left to refund", async () => {
    renderDialog({ paid: 400, refunded: 100 });
    await userEvent.type(copiesBox("Civil Procedure"), "3");
    expect(screen.getByRole("textbox", { name: /Refund amount/ })).toHaveValue("300");
  });

  it("refuses more copies than are left, and a refund above what is left", async () => {
    const { onSubmit } = renderDialog();
    await userEvent.type(copiesBox("Civil Procedure"), "5");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    expect(await screen.findByText("Only 3 copies are left to return.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.clear(copiesBox("Civil Procedure"));
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    const refund = screen.getByRole("textbox", { name: /Refund amount/ });
    await userEvent.clear(refund);
    await userEvent.type(refund, "900");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    expect(await screen.findByText("That is more than can still be refunded.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("needs a note when the reason is Other", async () => {
    const { onSubmit } = renderDialog();
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Why/ }), "OTHER");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    expect(await screen.findByText("Write a short note for Other.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole("textbox", { name: /Note/ }), "Customer changed their mind");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Refund method/ }), "CASH");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it("needs a refund method when the amount is above zero", async () => {
    const { onSubmit } = renderDialog();
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    expect(await screen.findByText("Choose how the refund was paid.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends the lines picked, the restock choice, the refund and the date", async () => {
    const { onSubmit, onClose } = renderDialog();
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    await userEvent.type(copiesBox("Penal Code"), "1");
    await userEvent.click(screen.getAllByRole("switch")[1]); // Penal Code: written off
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Refund method/ }), "CASH");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      lines: [
        { lineId: "line-1", qty: 1, restock: true },
        { lineId: "line-2", qty: 1, restock: false },
      ],
      reason: "CUSTOMER_RETURNED",
      note: null,
      refundAmount: 350,
      refundMethod: "CASH",
      refundedOn: todayInDhaka(),
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("sends restock false for every line when the dialog does not offer the shelf choice", async () => {
    const { onSubmit } = renderDialog({ allowRestock: false });
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Refund method/ }), "BKASH");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].lines).toEqual([{ lineId: "line-1", qty: 1, restock: false }]);
  });

  it("with no lines it only records a refund, and refuses a zero refund", async () => {
    const { onSubmit } = renderDialog({ title: "Refund", lines: [], paid: 500, refunded: 0 });
    expect(screen.getByText("Refund", { selector: "h2" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Record Refund" }));
    expect(await screen.findByText("Choose at least one copy to return, or enter a refund amount.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    const refund = screen.getByRole("textbox", { name: /Refund amount/ });
    await userEvent.clear(refund);
    await userEvent.type(refund, "120");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Refund method/ }), "BANK");
    await userEvent.click(screen.getByRole("button", { name: "Record Refund" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ lines: [], refundAmount: 120, refundMethod: "BANK" });
  });

  it("keeps the dialog open and shows the refusal when the save fails", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("nope");
    });
    const { onClose } = renderDialog({ onSubmit });
    await userEvent.type(copiesBox("Civil Procedure"), "1");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /Refund method/ }), "CASH");
    await userEvent.click(screen.getByRole("button", { name: "Save Return" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
    expect(onClose).not.toHaveBeenCalled();
  });
});
