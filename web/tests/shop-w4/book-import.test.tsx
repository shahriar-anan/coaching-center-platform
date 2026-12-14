import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BookImport } from "@/components/shop/admin/catalog/book-import";
import type { ImportPreview } from "@/lib/api/shop/types";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const PREVIEW = "/api/v1/staff/shop/books/import/preview";
const COMMIT = "/api/v1/staff/shop/books/import/t1/commit";

/**
 * The CSV goes up through XMLHttpRequest (for progress), which the JSON mock does not see. Answer each upload by its path here.
 */
function answerUploads(routes: Record<string, unknown>) {
  const paths: string[] = [];
  const open = vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(function (this: XMLHttpRequest, _method: string, url: string | URL) {
    Object.defineProperty(this, "requestPath", { value: new URL(String(url), "http://localhost").pathname, configurable: true });
  });
  const header = vi.spyOn(XMLHttpRequest.prototype, "setRequestHeader").mockImplementation(() => undefined);
  const send = vi.spyOn(XMLHttpRequest.prototype, "send").mockImplementation(function (this: XMLHttpRequest) {
    const path = (this as unknown as { requestPath: string }).requestPath;
    paths.push(path);
    const known = path in routes;
    Object.defineProperty(this, "status", { value: known ? 200 : 404, configurable: true });
    Object.defineProperty(this, "responseText", { value: JSON.stringify(known ? routes[path] : {}), configurable: true });
    Object.defineProperty(this, "getAllResponseHeaders", { value: () => "", configurable: true });
    this.onload?.(new ProgressEvent("load"));
  });
  return {
    paths,
    restore: () => {
      open.mockRestore();
      header.mockRestore();
      send.mockRestore();
    },
  };
}

function preview(overrides: Partial<ImportPreview> = {}): ImportPreview {
  return {
    token: "t1",
    rows: [
      { line: 2, action: "CREATE", title: "Missing Price Book", errors: ["Price is missing"] },
      { line: 3, action: "UPDATE", title: "Good Book", errors: [] },
    ],
    creates: 1,
    updates: 1,
    errors: 1,
    ...overrides,
  };
}

function csvFile() {
  return new File(["title,price\nMissing Price Book,\nGood Book,300\n"], "books.csv", { type: "text/csv" });
}

async function chooseAndCheck(container: HTMLElement) {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) throw new Error("no file input on the import page");
  await userEvent.upload(input, csvFile());
  await userEvent.click(screen.getByRole("button", { name: "Check file" }));
}

describe("CSV book import", () => {
  it("shows the problem rows and blocks the import", async () => {
    const uploads = answerUploads({ [PREVIEW]: preview() });
    const api = mockApi({ [`POST ${COMMIT}`]: { created: 0, updated: 0 } });
    const { container } = renderWithProviders(<BookImport />, { user: fixtures.masterAdmin, locale: "en" });

    await chooseAndCheck(container);

    expect((await screen.findAllByText("Price is missing")).length).toBeGreaterThan(0);
    expect(uploads.paths).toEqual([PREVIEW]);
    expect(screen.getByText("Fix the rows with problems before you import.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
    expect(api.calls.some((call) => call.path === COMMIT)).toBe(false);
    uploads.restore();
  });

  it("allows the import when every row is clean", async () => {
    const uploads = answerUploads({
      [PREVIEW]: preview({
        rows: [{ line: 2, action: "UPDATE", title: "Good Book", errors: [] }],
        creates: 0,
        updates: 1,
        errors: 0,
      }),
    });
    const api = mockApi({ [`POST ${COMMIT}`]: { created: 0, updated: 1 } });
    const { container } = renderWithProviders(<BookImport />, { user: fixtures.masterAdmin, locale: "en" });

    await chooseAndCheck(container);

    const importButton = await screen.findByRole("button", { name: "Import" });
    await waitFor(() => expect(importButton).toBeEnabled());
    await userEvent.click(importButton);
    await waitFor(() => expect(api.calls.some((call) => call.path === COMMIT)).toBe(true));
    uploads.restore();
  });
});
