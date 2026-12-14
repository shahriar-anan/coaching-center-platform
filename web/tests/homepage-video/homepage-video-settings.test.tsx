import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HomepageVideoSettings } from "@/components/staff/site/homepage-video-settings";
import en from "@/i18n/messages/en/staffAdmin";
import { apiError, mockApi, renderWithProviders } from "../helpers";

const copy = en.homepageVideo;

describe("HomepageVideoSettings", () => {
  it("sets a video from a YouTube link", async () => {
    let current: { videoId?: string; title?: string } = {};
    const api = mockApi({
      "GET /api/v1/staff/homepage-video": () => current,
      "PUT /api/v1/staff/homepage-video": ({ body }: { body: unknown }) => {
        expect(body).toEqual({ url: "https://youtu.be/abcDEF12345" });
        current = { videoId: "abcDEF12345", title: "Welcome" };
        return current;
      },
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    expect(await screen.findByText(copy.none)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(copy.linkLabel, { exact: false }), "https://youtu.be/abcDEF12345");
    await userEvent.click(screen.getByRole("button", { name: copy.save }));

    expect(await screen.findByText("Welcome")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.replace })).toBeInTheDocument();
    expect(api.calls.some((call) => call.method === "PUT")).toBe(true);
  });

  it("says why YouTube refused the link", async () => {
    mockApi({
      "GET /api/v1/staff/homepage-video": {},
      "PUT /api/v1/staff/homepage-video": () => apiError(400, "INVALID_YOUTUBE_URL", "EMBED_OFF"),
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    await userEvent.type(await screen.findByLabelText(copy.linkLabel, { exact: false }), "https://youtu.be/abcDEF12345");
    await userEvent.click(screen.getByRole("button", { name: copy.save }));
    expect(await screen.findByText(copy.reason.EMBED_OFF)).toBeInTheDocument();
  });

  it("removes the video after a confirm", async () => {
    let current: { videoId?: string; title?: string } = { videoId: "abcDEF12345", title: "Welcome" };
    const api = mockApi({
      "GET /api/v1/staff/homepage-video": () => current,
      "DELETE /api/v1/staff/homepage-video": () => {
        current = {};
        return undefined;
      },
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    await userEvent.click(await screen.findByRole("button", { name: copy.remove }));
    const buttons = await screen.findAllByRole("button", { name: copy.remove });
    await userEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(api.calls.some((call) => call.method === "DELETE")).toBe(true));
    expect(await screen.findByText(copy.none)).toBeInTheDocument();
  });
});
