import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ShopWritersPage } from "@/components/shop/admin/catalog/writers-page";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

function renderPage() {
  const api = mockApi({
    "GET /api/v1/staff/shop/writers": [],
    "POST /api/v1/staff/shop/writers": { id: "w-1", nameEn: "", nameBn: "রহিম", aboutEn: null, aboutBn: null, books: 0 },
  });
  renderWithProviders(<ShopWritersPage />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/writers" });
  return api;
}

describe("writers page: one name is enough", () => {
  it("saves a writer with only a Bangla name", async () => {
    const api = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add" }));
    await userEvent.type(screen.getByLabelText("Name in Bangla"), "রহিম");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.calls.some((call) => call.method === "POST")).toBe(true));
    expect(api.calls.find((call) => call.method === "POST")?.body).toMatchObject({ nameEn: "", nameBn: "রহিম" });
  });

  it("refuses a writer with neither name, without calling the API", async () => {
    const api = renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Add" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findAllByText("This is required.")).toHaveLength(2);
    expect(api.calls.some((call) => call.method === "POST")).toBe(false);
  });
});
