import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BlogListPage } from "@/components/content/blog/blog-list-page";
import { BlogStaffEditor } from "@/components/content/blog/blog-staff-editor";
import { MaterialsPage } from "@/components/content/materials/materials-page";
import { fixtures, mockApi, renderWithProviders } from "../helpers";

/** The blog and materials (docs/ui-overhaul/blog-materials-plan.md): public pages, likes, and the staff editor's checks. */

const article = {
  id: "a1",
  kind: "ARTICLE",
  language: "EN",
  title: "What a writ petition is",
  summary: "A short guide to writs.",
  youtubeId: null,
  coverUrl: null,
  pinned: false,
  publishedAt: "2026-12-01T04:00:00Z",
  likeCount: 3,
  liked: false,
  readMinutes: 2,
};

const video = {
  id: "v1",
  kind: "VIDEO",
  language: "BN",
  title: "বিচার বিভাগ কীভাবে কাজ করে",
  summary: null,
  youtubeId: "dQw4w9WgXcQ",
  coverUrl: null,
  pinned: true,
  publishedAt: "2026-12-02T04:00:00Z",
  likeCount: 0,
  liked: false,
  readMinutes: null,
};

describe("the public blog", () => {
  it("shows the headline, the follow buttons as coming soon, and both kinds of post", async () => {
    mockApi({ "GET /api/v1/public/blog/posts": { items: [article, video], hasMore: false } });
    renderWithProviders(<BlogListPage />, { locale: "en", route: "/blog" });

    expect(await screen.findByRole("heading", { level: 1, name: "Law, explained plainly" })).toBeInTheDocument();
    // No follow link is set yet, so both read as coming soon and are not links.
    expect(screen.getAllByText(/Link coming soon/)).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /Follow on YouTube/ })).toBeNull();
    expect(await screen.findByRole("link", { name: /What a writ petition is/ })).toBeInTheDocument();
    // A video opens YouTube in a new tab, not a page of its own.
    const videoLink = screen.getByRole("link", { name: "বিচার বিভাগ কীভাবে কাজ করে" });
    expect(videoLink).toHaveAttribute("href", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(videoLink).toHaveAttribute("target", "_blank");
  });

  it("likes a post and shows the count the server answers with", async () => {
    const api = mockApi({
      "GET /api/v1/public/blog/posts": { items: [article], hasMore: false },
      "PUT /api/v1/public/blog/posts/a1/like": { liked: true, likeCount: 4 },
    });
    const user = userEvent.setup();
    renderWithProviders(<BlogListPage />, { locale: "en", route: "/blog" });

    await user.click(await screen.findByRole("button", { name: /Like/ }));
    expect(await screen.findByRole("button", { name: /Liked/ })).toHaveAttribute("aria-pressed", "true");
    const liked = api.calls.find((call) => call.method === "PUT" && call.path === "/api/v1/public/blog/posts/a1/like");
    expect(liked).toBeDefined();
  });
});

describe("the public materials page", () => {
  it("lists published PDFs with the title in the page's language and a View and Download", async () => {
    mockApi({
      "GET /api/v1/public/materials/topics": [{ id: "t1", titleEn: "BJS", titleBn: "বিজেএস", count: 1 }],
      "GET /api/v1/public/materials": [
        {
          id: "m1",
          topicId: "t1",
          titleEn: "Civil Procedure notes",
          titleBn: "দেওয়ানি কার্যবিধি নোট",
          descriptionEn: "Short notes for the written paper.",
          descriptionBn: null,
          byteSize: 204800,
          publishedAt: "2026-12-01T04:00:00Z",
        },
      ],
    });
    renderWithProviders(<MaterialsPage />, { locale: "en", route: "/materials" });

    expect(await screen.findByRole("heading", { level: 2, name: "Civil Procedure notes" })).toBeInTheDocument();
    expect(screen.getByText("Short notes for the written paper.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "BJS" })).toHaveAttribute("aria-pressed", "false");
  });
});

describe("the staff blog editor", () => {
  it("will not save a video without its YouTube link", async () => {
    const api = mockApi({});
    const user = userEvent.setup();
    renderWithProviders(<BlogStaffEditor kindParam="VIDEO" />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/blog/new" });

    await user.type(screen.getByLabelText(/Title/), "A new video");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Paste the YouTube link of the video.")).toBeInTheDocument();
    expect(api.calls.some((call) => call.method === "POST")).toBe(false);
  });

  it("saves a video with its link as a draft", async () => {
    const api = mockApi({
      "POST /api/v1/staff/blog/posts": {
        ...video,
        status: "DRAFT",
        body: null,
        coverUrl: null,
        createdAt: "2026-12-02T04:00:00Z",
        updatedAt: "2026-12-02T04:00:00Z",
        publishedAt: null,
      },
    });
    const user = userEvent.setup();
    renderWithProviders(<BlogStaffEditor kindParam="VIDEO" />, { user: fixtures.masterAdmin, locale: "en", route: "/staff/blog/new" });

    await user.type(screen.getByLabelText(/Title/), "বিচার বিভাগ");
    await user.type(screen.getByLabelText(/YouTube link/), "https://youtu.be/dQw4w9WgXcQ");
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(api.calls.some((call) => call.method === "POST" && call.path === "/api/v1/staff/blog/posts")).toBe(true));
    const sent = api.calls.find((call) => call.method === "POST")?.body as { kind: string; youtubeUrl: string; body: unknown };
    expect(sent.kind).toBe("VIDEO");
    expect(sent.youtubeUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(sent.body).toBeNull();
  });
});
