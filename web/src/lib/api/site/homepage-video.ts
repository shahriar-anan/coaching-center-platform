"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";

/** One homepage video: a YouTube video id and the title YouTube gave it (null when it gave none). */
export type HomepageVideo = { videoId: string; title: string | null };

/** The homepage videos (`/api/v1/public/homepage-video`) in show order; an empty list when none is set. */
export type HomepageVideos = { videos: HomepageVideo[] };

/** The most videos the hero holds (the API refuses more). */
export const MAX_HOMEPAGE_VIDEOS = 8;

const keys = {
  public: ["homepage-video", "public"] as const,
  staff: ["homepage-video", "staff"] as const,
};

/** The videos the homepage hero shows, read by every visitor. Cached for five minutes; they change rarely. */
export function useHomepageVideo() {
  return useQuery({
    queryKey: keys.public,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => apiRequest<HomepageVideos>("/api/v1/public/homepage-video", { signal }),
  });
}

/** The same list for the Master Admin's settings page, read fresh. */
export function useStaffHomepageVideo() {
  return useQuery({
    queryKey: keys.staff,
    staleTime: 0,
    queryFn: ({ signal }) => apiRequest<HomepageVideos>("/api/v1/staff/homepage-video", { signal }),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["homepage-video"] });
}

/** Adds a video from a YouTube link. The API checks the link with YouTube and answers 400 with the reason when it cannot be shown. */
export function useAddHomepageVideo() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (url: string) =>
      apiRequest<HomepageVideos>("/api/v1/staff/homepage-video", { method: "PUT", body: { url } }),
    onSuccess: refresh,
  });
}

/** Sets the show order from the video ids, first to last. */
export function useReorderHomepageVideos() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<HomepageVideos>("/api/v1/staff/homepage-video/order", { method: "PUT", body: { ids } }),
    onSuccess: refresh,
  });
}

/** Takes one video off the homepage. */
export function useRemoveHomepageVideo() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (videoId: string) =>
      apiRequest<HomepageVideos>(`/api/v1/staff/homepage-video?videoId=${encodeURIComponent(videoId)}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
}
