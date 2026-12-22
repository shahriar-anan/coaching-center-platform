import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBlob, apiRequest, apiUpload } from "@/lib/api/client";

/** BJS shows as judges, BAR as advocates, OTHER as others. */
export type StoryTrack = "BJS" | "BAR" | "OTHER";

export const STORY_TRACKS: StoryTrack[] = ["BJS", "BAR", "OTHER"];

/** The texts of a story. Bangla is always set; English is optional and falls back to Bangla on screen. */
type StoryFields = {
  track: StoryTrack;
  nameBn: string;
  nameEn: string | null;
  titleBn: string;
  titleEn: string | null;
  examBn: string | null;
  examEn: string | null;
  resultYear: number | null;
  meritRank: number | null;
  quoteBn: string | null;
  quoteEn: string | null;
  storyBn: string | null;
  storyEn: string | null;
};

/** A published story as visitors see it. `photoUrl` and `thumbUrl` are public, versioned API paths. */
export type PublicStory = StoryFields & {
  id: string;
  focusX: number;
  focusY: number;
  photoUrl: string | null;
  thumbUrl: string | null;
};

/** A story as the staff screens show it. Its photo paths need the sign-in token (load them with `loadStaffStoryPhoto`). */
export type StaffStory = PublicStory & {
  published: boolean;
  publishedAt: string | null;
  consentAt: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
};

export type StoryInput = StoryFields & { focusX: number; focusY: number };

/** The longest texts the API takes. */
export const STORY_LIMITS = { name: 120, title: 120, exam: 80, quote: 240, story: 4000 } as const;

export const storyKeys = {
  all: ["success-stories"] as const,
  public: ["success-stories", "public"] as const,
  staff: ["success-stories", "staff"] as const,
  staffOne: (id: string) => ["success-stories", "staff", id] as const,
};

type TextField = "name" | "title" | "exam" | "quote" | "story";

/** A field in the reader's language: the English when the reader chose English and it is there, else the Bangla. */
export function storyText(story: StoryFields, field: TextField, locale: "en" | "bn"): string {
  const bn = story[`${field}Bn`] ?? "";
  const en = story[`${field}En`];
  return locale === "en" && en ? en : bn;
}

/** The published stories, in the staff's order. Five minutes fresh, like the other homepage sections. */
export function useSuccessStories() {
  return useQuery({
    queryKey: storyKeys.public,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => apiRequest<PublicStory[]>("/api/v1/public/success-stories", { signal }),
  });
}

export function useStaffSuccessStories() {
  return useQuery({
    queryKey: storyKeys.staff,
    queryFn: ({ signal }) => apiRequest<StaffStory[]>("/api/v1/staff/success-stories", { signal }),
  });
}

export function useStaffSuccessStory(id: string | undefined) {
  return useQuery({
    queryKey: storyKeys.staffOne(id ?? ""),
    enabled: Boolean(id),
    queryFn: ({ signal }) => apiRequest<StaffStory>(`/api/v1/staff/success-stories/${id}`, { signal }),
  });
}

/** Every staff write refreshes both the staff lists and the public list. */
function useStoryMutation<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: storyKeys.all }),
  });
}

export function useSaveStory() {
  return useStoryMutation((input: StoryInput & { id?: string }) => {
    const { id, ...body } = input;
    return id
      ? apiRequest<StaffStory>(`/api/v1/staff/success-stories/${id}`, { method: "PUT", body })
      : apiRequest<StaffStory>("/api/v1/staff/success-stories", { method: "POST", body });
  });
}

/** Sets the photo when `file` is given, else removes it. */
export function useStoryPhoto() {
  return useStoryMutation(async (input: { id: string; file: File | null }) => {
    if (input.file) {
      const form = new FormData();
      form.append("file", input.file);
      return apiUpload<StaffStory>(`/api/v1/staff/success-stories/${input.id}/photo`, form, { method: "PUT" });
    }
    return apiRequest<StaffStory>(`/api/v1/staff/success-stories/${input.id}/photo`, { method: "DELETE" });
  });
}

/** Publishes (with the consent tick the first time) or hides a story. */
export function useStoryVisibility() {
  return useStoryMutation((input: { id: string; action: "publish" | "hide"; consent?: boolean }) =>
    apiRequest<StaffStory>(`/api/v1/staff/success-stories/${input.id}/${input.action}`, {
      method: "POST",
      body: input.action === "publish" ? { consent: Boolean(input.consent) } : undefined,
    }),
  );
}

/** Saves the order: every story once. */
export function useReorderStories() {
  return useStoryMutation((ids: string[]) =>
    apiRequest<StaffStory[]>("/api/v1/staff/success-stories/order", { method: "POST", body: { ids } }),
  );
}

export function useDeleteStory() {
  return useStoryMutation((id: string) => apiRequest<void>(`/api/v1/staff/success-stories/${id}`, { method: "DELETE" }));
}

/** A staff photo, loaded with the sign-in token. */
export function loadStaffStoryPhoto(path: string): Promise<Blob> {
  return apiBlob(path);
}
