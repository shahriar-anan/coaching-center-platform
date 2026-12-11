"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";

/** The homepage video (`/api/v1/public/homepage-video`): a YouTube video id and its title, or both null when none is set. */
export type HomepageVideo = { videoId: string | null; title: string | null };

const keys = {
  public: ["homepage-video", "public"] as const,
  staff: ["homepage-video", "staff"] as const,
};

/** The video the homepage hero plays, read by every visitor. Cached for five minutes; it changes rarely. */
export function useHomepageVideo() {
  return useQuery({
    queryKey: keys.public,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => apiRequest<HomepageVideo>("/api/v1/public/homepage-video", { signal }),
  });
}

/** The same video for the Master Admin's settings page, read fresh. */
export function useStaffHomepageVideo() {
  return useQuery({
    queryKey: keys.staff,
    staleTime: 0,
    queryFn: ({ signal }) => apiRequest<HomepageVideo>("/api/v1/staff/homepage-video", { signal }),
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["homepage-video"] });
}

/** Sets the video from a YouTube link. The API checks the link with YouTube and answers 400 with the reason when it cannot be shown. */
export function useSetHomepageVideo() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (url: string) =>
      apiRequest<HomepageVideo>("/api/v1/staff/homepage-video", { method: "PUT", body: { url } }),
    onSuccess: refresh,
  });
}

/** Takes the video off the homepage. */
export function useRemoveHomepageVideo() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => apiRequest<void>("/api/v1/staff/homepage-video", { method: "DELETE" }),
    onSuccess: refresh,
  });
}
