import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DeleteRecordDialog } from "@/components/shop/admin/money/delete-record-dialog";
import type { DeletePreview } from "@/lib/api/shop/types";
import { renderWithProviders } from "../helpers";

const preview: DeletePreview = {
  code: "OFS-000042",
  copies: [
    { bookId: "b1", title: "Civil Procedure", qty: 2 },
    { bookId: "b2", title: "Penal Code", qty: 1 },
  ],
};

function renderDelete(overrides: Partial<Parameters<typeof DeleteRecordDialog>[0]> = {}) {
  const onConfirm = vi.fn(async () => undefined);
  const onClose = vi.fn();
  renderWithProviders(
    <DeleteRecordDialog
      open
      onClose={onClose}
      kind="sale"
      preview={preview}
      loading={false}
      onConfirm={onConfirm}
      {...overrides}
    />,
    { locale: "en" },
  );
  return { onConfirm, onClose };
}

describe("the delete dialog (W2)", () => {
  it("starts with the copies-back tick on, and lists the books and copies under it", () => {
    renderDelete();
    const tick = screen.getByRole("checkbox", { name: "Put the 3 copies back in stock" });
    expect(tick).toBeChecked();
    expect(screen.getByText("Civil Procedure × 2")).toBeInTheDocument();
    expect(screen.getByText("Penal Code × 1")).toBeInTheDocument();
  });

  it("confirms with restock true when the tick is on", async () => {
    const { onConfirm, onClose } = renderDelete();
    await userEvent.click(screen.getByRole("button", { name: "Delete sale" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(true));
    expect(onClose).toHaveBeenCalled();
  });

  it("confirms with restock false when the tick is taken off", async () => {
    const { onConfirm } = renderDelete();
    await userEvent.click(screen.getByRole("checkbox", { name: "Put the 3 copies back in stock" }));
    expect(screen.getByText("Not ticked: the stock stays as it is. The history keeps a zero line that says the copies were not returned.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete sale" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(false));
  });

  it("has no tick when no copies are out", async () => {
    const { onConfirm } = renderDelete({ preview: { code: "OFS-000043", copies: [] } });
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Delete sale" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(false));
  });

  it("shows the paid-online warning for an order that has not been refunded", () => {
    renderDelete({ kind: "order", preview: { code: "ORD-000007", copies: [], paidUnrefunded: 450 } });
    expect(screen.getByRole("heading", { name: "Delete order" })).toBeInTheDocument();
    expect(screen.getByText(/has not been refunded\. The payment stays on SSLCommerz\./)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete order" })).toBeInTheDocument();
  });

  it("shows no paid warning for a sale", () => {
    renderDelete({ preview: { code: "OFS-000044", copies: [], paidUnrefunded: 450 } });
    expect(screen.queryByText(/has not been refunded/)).not.toBeInTheDocument();
  });

  it("keeps the dialog open and shows the refusal when the delete fails", async () => {
    const onConfirm = vi.fn(async () => {
      throw new Error("refused");
    });
    const { onClose } = renderDelete({ onConfirm });
    await userEvent.click(screen.getByRole("button", { name: "Delete sale" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Please try again.");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("the delete dialog without a preview (W2)", () => {
  it("offers no delete when the preview could not be read", () => {
    renderDelete({ preview: undefined, loading: false });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not check what would be removed.");
    expect(screen.queryByRole("button", { name: "Delete sale" })).not.toBeInTheDocument();
  });
});
