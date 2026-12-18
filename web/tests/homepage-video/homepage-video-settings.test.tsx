import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HomepageVideoSettings } from "@/components/staff/site/homepage-video-settings";
import en from "@/i18n/messages/en/staffAdmin";
import { apiError, mockApi, renderWithProviders } from "../helpers";

const copy = en.homepageVideo;

type Video = { videoId: string; title: string };
const welcome: Video = { videoId: "abcDEF12345", title: "Welcome" };
const tour: Video = { videoId: "zyxWVU98765", title: "Campus tour" };

describe("HomepageVideoSettings", () => {
  it("adds a video from a YouTube link, and shows it in the list", async () => {
    let videos: Video[] = [];
    const api = mockApi({
      "GET /api/v1/staff/homepage-video": () => ({ videos }),
      "PUT /api/v1/staff/homepage-video": ({ body }: { body: unknown }) => {
        expect(body).toEqual({ url: "https://youtu.be/abcDEF12345" });
        videos = [welcome];
        return { videos };
      },
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    expect(await screen.findByText(copy.none)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(copy.linkLabel, { exact: false }), "https://youtu.be/abcDEF12345");
    await userEvent.click(screen.getByRole("button", { name: copy.save }));

    expect(await screen.findByText("Welcome")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.remove })).toBeInTheDocument();
    expect(api.calls.some((call) => call.method === "PUT")).toBe(true);
  });

  it("says why YouTube refused the link", async () => {
    mockApi({
      "GET /api/v1/staff/homepage-video": { videos: [] },
      "PUT /api/v1/staff/homepage-video": () => apiError(400, "INVALID_YOUTUBE_URL", "EMBED_OFF"),
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    await userEvent.type(await screen.findByLabelText(copy.linkLabel, { exact: false }), "https://youtu.be/abcDEF12345");
    await userEvent.click(screen.getByRole("button", { name: copy.save }));
    expect(await screen.findByText(copy.reason.EMBED_OFF)).toBeInTheDocument();
  });

  it("moves a video down, sending the whole new order", async () => {
    let videos: Video[] = [welcome, tour];
    const api = mockApi({
      "GET /api/v1/staff/homepage-video": () => ({ videos }),
      "PUT /api/v1/staff/homepage-video/order": ({ body }: { body: unknown }) => {
        const ids = (body as { ids: string[] }).ids;
        videos = ids.map((id) => videos.find((video) => video.videoId === id) as Video);
        return { videos };
      },
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    const down = await screen.findAllByRole("button", { name: copy.moveDown });
    expect(screen.getAllByRole("button", { name: copy.moveUp })[0]).toBeDisabled();
    expect(down[down.length - 1]).toBeDisabled();
    await userEvent.click(down[0]);

    await waitFor(() => {
      const sent = api.calls.find((call) => call.path === "/api/v1/staff/homepage-video/order");
      expect(sent?.body).toEqual({ ids: [tour.videoId, welcome.videoId] });
    });
    await waitFor(() => {
      const rows = screen.getAllByRole("listitem").map((item) => item.textContent ?? "");
      const at = (text: string) => rows.findIndex((row) => row.includes(text));
      expect(at("Campus tour")).toBeGreaterThan(-1);
      expect(at("Campus tour")).toBeLessThan(at("Welcome"));
    });
  });

  it("removes one video after a confirm, by its id, and keeps the other", async () => {
    let videos: Video[] = [welcome, tour];
    const api = mockApi({
      "GET /api/v1/staff/homepage-video": () => ({ videos }),
      "DELETE /api/v1/staff/homepage-video": () => {
        videos = [tour];
        return { videos };
      },
    });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    await userEvent.click((await screen.findAllByRole("button", { name: copy.remove }))[0]);
    const buttons = await screen.findAllByRole("button", { name: copy.remove });
    await userEvent.click(buttons[buttons.length - 1]);

    await waitFor(() => {
      const sent = api.calls.find((call) => call.method === "DELETE");
      expect(sent?.search).toBe("?videoId=abcDEF12345");
    });
    expect(await screen.findByText("Campus tour")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Welcome")).not.toBeInTheDocument());
  });

  it("with eight videos the add button is off", async () => {
    const eight: Video[] = Array.from({ length: 8 }, (_, index) => ({ videoId: `video${index}abcde`, title: `Video ${index + 1}` }));
    mockApi({ "GET /api/v1/staff/homepage-video": { videos: eight } });
    renderWithProviders(<HomepageVideoSettings />, { locale: "en" });

    await userEvent.type(await screen.findByLabelText(copy.linkLabel, { exact: false }), "https://youtu.be/abcDEF12345");
    expect(screen.getByRole("button", { name: copy.save })).toBeDisabled();
  });
});
