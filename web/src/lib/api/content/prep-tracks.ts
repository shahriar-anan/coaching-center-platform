"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/api/client";

/** The icons a track can show. Each is the lucide icon of the same name; the API accepts only these. */
export const PREP_TRACK_ICONS = [
  "gavel",
  "scale",
  "landmark",
  "book-open",
  "graduation-cap",
  "briefcase",
  "file-text",
  "shield-check",
] as const;

export type PrepTrackIcon = (typeof PREP_TRACK_ICONS)[number];

/** The exam link: no category means all exams; a category comes with its exam type. */
export type PrepExamLink = { show: boolean; categoryId: string | null; type: "MCQ" | "WRITTEN" | null };

/** The course link: no category means all courses. */
export type PrepCourseLink = { show: boolean; categoryId: string | null };

export type PrepPackagesLink = { show: boolean };

/** One track on the homepage's "What are you preparing for?" section, in both languages. */
export type PrepTrack = {
  id: string;
  icon: PrepTrackIcon;
  shortEn: string;
  shortBn: string;
  tagEn: string;
  tagBn: string;
  titleEn: string;
  titleBn: string;
  leadEn: string;
  leadBn: string;
  bulletsEn: string[];
  bulletsBn: string[];
  examLink: PrepExamLink;
  courseLink: PrepCourseLink;
  packagesLink: PrepPackagesLink;
};

/** The whole section: its heading and subtitle, and 1 to 4 tracks. */
export type PrepTracks = {
  titleEn: string;
  titleBn: string;
  subtitleEn: string;
  subtitleBn: string;
  tracks: PrepTrack[];
};

const keys = {
  public: ["prep-tracks", "public"] as const,
  staff: ["prep-tracks", "staff"] as const,
};

/** The saved section for the homepage, or null when none is saved (the homepage then shows its built-in text). */
export function usePrepTracks() {
  return useQuery({
    queryKey: keys.public,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) =>
      (await apiRequest<PrepTracks | undefined>("/api/v1/public/homepage/prep-tracks", { signal })) ?? null,
  });
}

/** The same section for the Master Admin's editor, read fresh. Null when none is saved. */
export function useStaffPrepTracks() {
  return useQuery({
    queryKey: keys.staff,
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (await apiRequest<PrepTracks | undefined>("/api/v1/staff/homepage/prep-tracks", { signal })) ?? null,
  });
}

/** Replaces the whole section. The API checks every field and answers 400 with the field errors when one is refused. */
export function useSavePrepTracks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tracks: PrepTracks) =>
      apiRequest<PrepTracks>("/api/v1/staff/homepage/prep-tracks", { method: "PUT", body: tracks }),
    onSuccess: (saved) => {
      queryClient.setQueryData(keys.staff, saved);
      queryClient.invalidateQueries({ queryKey: keys.public });
    },
  });
}

/** Deletes the saved section, so the homepage shows its built-in text again. */
export function useResetPrepTracks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<void>("/api/v1/staff/homepage/prep-tracks", { method: "DELETE" }),
    onSuccess: () => {
      queryClient.setQueryData(keys.staff, null);
      queryClient.invalidateQueries({ queryKey: keys.public });
    },
  });
}
