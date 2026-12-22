import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { WriterPicker } from "@/components/shop/admin/catalog/book-editor-parts";
import { writerNamesFrom, hasBanglaLetter } from "@/components/shop/admin/catalog/book-form";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

const WRITERS = Array.from({ length: 10 }, (_, index) => ({
  id: `w-${index + 1}`,
  nameEn: `Writer ${index + 1}`,
  nameBn: "",
  aboutEn: null,
  aboutBn: null,
  books: 0,
}));

/** The picker inside a form, as it sits inside the book form. `onSubmit` is the book form's submit. */
function Harness({ onSubmit }: { onSubmit: () => void }) {
  const [ids, setIds] = useState<string[]>([]);
  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit();
  }
  return (
    <form onSubmit={submit}>
      <WriterPicker value={ids} onChange={setIds} />
      <button type="submit">Book save</button>
      <output aria-label="picked">{ids.join(",")}</output>
    </form>
  );
}

function routes(extra: Record<string, unknown> = {}) {
  return mockApi({
    "GET /api/v1/staff/shop/writers": ({ url }: { url: URL }) => {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      return WRITERS.filter((writer) => writer.nameEn.toLowerCase().includes(q));
    },
    ...extra,
  });
}

function renderPicker(onSubmit = () => undefined) {
  return renderWithProviders(<Harness onSubmit={onSubmit} />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/bookstore/books/new" });
}

describe("writer picker", () => {
  it("shows no writer list before anything is typed", async () => {
    routes();
    renderPicker();
    expect(await screen.findByRole("button", { name: "Show all writers" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
  });

  it("filters the list as the search is typed", async () => {
    routes();
    renderPicker();
    const search = await screen.findByPlaceholderText("Search writers");
    await userEvent.type(search, "Writer 10");
    expect(await screen.findByText("Writer 10")).toBeInTheDocument();
    expect(screen.queryByText("Writer 2")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Add" })).toHaveLength(1);
  });

  it("shows at most eight writers, then more on Show more", async () => {
    routes();
    renderPicker();
    await userEvent.click(await screen.findByRole("button", { name: "Show all writers" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Add" })).toHaveLength(8));
    await userEvent.click(screen.getByRole("button", { name: "Show more" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Add" })).toHaveLength(10));
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("Hide list clears the search and hides the list again", async () => {
    routes();
    renderPicker();
    const search = await screen.findByPlaceholderText("Search writers");
    await userEvent.type(search, "Writer 3");
    expect(await screen.findByText("Writer 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Hide list" }));
    expect(await screen.findByRole("button", { name: "Show all writers" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
  });

  it("saves a new writer with the writer API, adds it, and does not save the book", async () => {
    const api = routes({
      "POST /api/v1/staff/shop/writers": { id: "w-new", nameEn: "Sadia Rahman", nameBn: "", aboutEn: null, aboutBn: null, books: 0 },
    });
    const onSubmit = vi.fn();
    renderPicker(onSubmit);
    await userEvent.click(await screen.findByRole("button", { name: "Add a new writer" }));
    await userEvent.type(screen.getByLabelText(/Writer's name/), "Sadia Rahman");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(screen.getByLabelText("picked")).toHaveTextContent("w-new"));
    expect(screen.getByText("Sadia Rahman")).toBeInTheDocument();
    const post = api.calls.find((call) => call.method === "POST");
    expect(post?.path).toBe("/api/v1/staff/shop/writers");
    expect(post?.body).toEqual({ nameEn: "Sadia Rahman", nameBn: "", aboutEn: null, aboutBn: null });
    expect(api.calls.some((call) => call.path.startsWith("/api/v1/staff/shop/books"))).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("sends one Bangla name as the Bangla name", async () => {
    const api = routes({
      "POST /api/v1/staff/shop/writers": { id: "w-bn", nameEn: "", nameBn: "রহিম উদ্দিন", aboutEn: null, aboutBn: null, books: 0 },
    });
    renderPicker();
    await userEvent.click(await screen.findByRole("button", { name: "Add a new writer" }));
    await userEvent.type(screen.getByLabelText(/Writer's name/), "রহিম উদ্দিন");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.calls.some((call) => call.method === "POST")).toBe(true));
    expect(api.calls.find((call) => call.method === "POST")?.body).toEqual({
      nameEn: "",
      nameBn: "রহিম উদ্দিন",
      aboutEn: null,
      aboutBn: null,
    });
  });

  it("Enter in the new-writer field saves the writer and does not submit the book form", async () => {
    const api = routes({
      "POST /api/v1/staff/shop/writers": { id: "w-enter", nameEn: "Enter Writer", nameBn: "", aboutEn: null, aboutBn: null, books: 0 },
    });
    const onSubmit = vi.fn();
    renderPicker(onSubmit);
    await userEvent.click(await screen.findByRole("button", { name: "Add a new writer" }));
    const field = screen.getByLabelText(/Writer's name/);
    await userEvent.type(field, "Enter Writer{Enter}");
    await waitFor(() => expect(api.calls.some((call) => call.method === "POST")).toBe(true));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("a blank writer name is refused without calling the API", async () => {
    const api = routes();
    renderPicker();
    await userEvent.click(await screen.findByRole("button", { name: "Add a new writer" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This is required.")).toBeInTheDocument();
    expect(api.calls.some((call) => call.method === "POST")).toBe(false);
  });
});

describe("writer name rule", () => {
  it("a Bangla letter in the typed name makes it the Bangla name", () => {
    expect(hasBanglaLetter("রহিম")).toBe(true);
    expect(hasBanglaLetter("Rahim")).toBe(false);
    expect(writerNamesFrom("রহিম উদ্দিন", "")).toEqual({ nameEn: "", nameBn: "রহিম উদ্দিন" });
    expect(writerNamesFrom("Rahim Uddin", "")).toEqual({ nameEn: "Rahim Uddin", nameBn: "" });
  });

  it("the optional other-language name goes to the other column", () => {
    expect(writerNamesFrom(" Rahim Uddin ", " রহিম উদ্দিন ")).toEqual({ nameEn: "Rahim Uddin", nameBn: "রহিম উদ্দিন" });
    expect(writerNamesFrom("রহিম উদ্দিন", "Rahim Uddin")).toEqual({ nameEn: "Rahim Uddin", nameBn: "রহিম উদ্দিন" });
  });
});
