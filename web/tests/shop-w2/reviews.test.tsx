import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { BookReviews } from "@/components/shop/buy/book-reviews";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

type Can = "YES" | "SIGN_IN" | "NOT_BUYER" | "OFF";

function reviewPage(can: Can, extra: { textAllowed?: boolean; items?: unknown[] } = {}) {
  return {
    summary: { average: 4, count: 2, histogram: [0, 0, 0, 1, 1] },
    items: extra.items ?? [
      { id: "r1", rating: 4, body: "Clear and useful.", authorName: "Test Reader", createdAt: "2026-12-01T00:00:00Z", mine: false, featured: false, status: "APPROVED" },
    ],
    hasMore: false,
    can,
    textAllowed: extra.textAllowed ?? true,
  };
}

function renderReviews(page: ReturnType<typeof reviewPage>) {
  mockApi({ "GET /api/v1/public/shop/books/b1/reviews": () => page });
  return renderWithProviders(<BookReviews bookId="b1" />, { user: fixtures.student, locale: "en" });
}

describe("the reviews block (W2), by the server's can value", () => {
  it("opens the form to a buyer, with stars and the text", async () => {
    renderReviews(reviewPage("YES"));
    expect(await screen.findByText("Clear and useful.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: /^Your rating$/i })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Your review/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post review" })).toBeInTheDocument();
  });

  it("asks a rating before posting", async () => {
    renderReviews(reviewPage("YES"));
    await userEvent.click(await screen.findByRole("button", { name: "Post review" }));
    expect(await screen.findByText("Choose a rating first.")).toBeInTheDocument();
  });

  it("sends a visitor to sign in, back to the book", async () => {
    renderReviews(reviewPage("SIGN_IN"));
    expect(await screen.findByText("Sign in to review this book.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login?next=%2Fbooks%2Fb1");
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
  });

  it("tells a non-buyer why, with no form", async () => {
    renderReviews(reviewPage("NOT_BUYER"));
    expect(await screen.findByText("Only people who have received this book can review it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
  });

  it("shows one line and nothing else when reviews are off", async () => {
    renderReviews(reviewPage("OFF", { items: [] }));
    expect(await screen.findByText("Reviews are turned off for the bookstore.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Post review" })).toBeNull();
    expect(screen.queryByText("Clear and useful.")).toBeNull();
  });

  it("gives stars only when the text is off", async () => {
    renderReviews(reviewPage("YES", { textAllowed: false }));
    expect(await screen.findByText("Only star ratings can be given right now.")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Your review/ })).toBeNull();
  });

  it("shows the caller's own pending review with its status, and offers to delete it", async () => {
    renderReviews(
      reviewPage("YES", {
        items: [
          { id: "mine", rating: 5, body: "My note", authorName: "Me", createdAt: "2026-12-02T00:00:00Z", mine: true, featured: false, status: "PENDING" },
        ],
      }),
    );
    expect(await screen.findByText("Waiting for approval")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Update review" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete my review" })).toBeInTheDocument();
  });
});
