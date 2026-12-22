import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  useDeleteOfflineSale,
  useOfflineDeletePreview,
  useOfflineReturn,
} from "@/lib/api/shop/admin-offline";
import { mockApi, renderWithProviders } from "../helpers";

const base = "/api/v1/staff/shop/offline-sales";

function PreviewProbe() {
  const preview = useOfflineDeletePreview("s1", true);
  return <p>{preview.data ? `${preview.data.code}: ${preview.data.copies.length} books` : "loading"}</p>;
}

function DeleteProbe({ restock, onDone }: { restock: boolean; onDone: () => void }) {
  const remove = useDeleteOfflineSale();
  return (
    <button onClick={() => remove.mutate({ id: "s1", restock }, { onSuccess: onDone })}>Delete now</button>
  );
}

function ReturnProbe() {
  const give = useOfflineReturn();
  return (
    <button
      onClick={() =>
        give.mutate({
          id: "s1",
          body: { lines: [{ lineId: "line-1", qty: 1, restock: true }], reason: "DAMAGED", note: null, refundAmount: 0, refundMethod: null, refundedOn: "2026-12-22" },
        })
      }
    >
      Return now
    </button>
  );
}

describe("the offline sale delete and return calls (W2)", () => {
  it("reads the delete preview: the code and the copies still out", async () => {
    mockApi({
      [`GET ${base}/s1/delete-preview`]: { code: "OFS-000042", copies: [{ bookId: "b1", title: "Civil Procedure", qty: 2 }] },
    });
    renderWithProviders(<PreviewProbe />, { locale: "en" });
    expect(await screen.findByText("OFS-000042: 1 books")).toBeInTheDocument();
  });

  it("sends the restock choice on the delete, even when it is false", async () => {
    const onDone = vi.fn();
    const { calls } = mockApi({ [`DELETE ${base}/s1`]: () => null });
    renderWithProviders(<DeleteProbe restock={false} onDone={onDone} />, { locale: "en" });
    await userEvent.click(screen.getByRole("button", { name: "Delete now" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    const call = calls.find((item) => item.method === "DELETE");
    expect(call?.path).toBe(`${base}/s1`);
    expect(call?.search).toBe("?restock=false");
  });

  it("sends the return body to the sale's returns route", async () => {
    const { calls } = mockApi({ [`POST ${base}/s1/returns`]: () => ({ id: "s1" }) });
    renderWithProviders(<ReturnProbe />, { locale: "en" });
    await userEvent.click(screen.getByRole("button", { name: "Return now" }));
    await waitFor(() => expect(calls.some((item) => item.method === "POST")).toBe(true));
    const call = calls.find((item) => item.method === "POST");
    expect(call?.path).toBe(`${base}/s1/returns`);
    expect(call?.body).toMatchObject({ reason: "DAMAGED", refundAmount: 0, lines: [{ lineId: "line-1", qty: 1, restock: true }] });
  });
});
