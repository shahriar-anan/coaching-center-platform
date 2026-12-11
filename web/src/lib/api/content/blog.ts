import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiBlob, apiRequest, apiUpload } from "@/lib/api/client";
import { browserId } from "@/lib/api/content/browser-id";

export type BlogKind = "ARTICLE" | "VIDEO";
export type BlogLanguage = "EN" | "BN";
export type BlogStatus = "DRAFT" | "PUBLISHED" | "HIDDEN";

/** A post as visitors see it in a list. */
export type BlogCard = {
  id: string;
  kind: BlogKind;
  language: BlogLanguage;
  title: string;
  summary: string | null;
  youtubeId: string | null;
  coverUrl: string | null;
  pinned: boolean;
  publishedAt: string | null;
  likeCount: number;
  liked: boolean;
  readMinutes: number | null;
};

export type BlogPost = { card: BlogCard; body: string | null };
export type BlogPage = { items: BlogCard[]; hasMore: boolean };
export type BlogLike = { liked: boolean; likeCount: number };

/** A post as the staff screens show it. */
export type StaffBlogPost = {
  id: string;
  kind: BlogKind;
  language: BlogLanguage;
  title: string;
  summary: string | null;
  body: string | null;
  youtubeId: string | null;
  coverUrl: string | null;
  status: BlogStatus;
  pinned: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
};

export type BlogPostInput = {
  kind: BlogKind;
  language: BlogLanguage;
  title: string;
  summary: string | null;
  body: string | null;
  youtubeUrl: string | null;
};

export const blogKeys = {
  public: ["blog", "public"] as const,
  list: (kind: string, q: string) => [...blogKeys.public, "list", kind, q] as const,
  post: (id: string) => [...blogKeys.public, "post", id] as const,
  staff: ["blog", "staff"] as const,
  staffList: (kind: string, status: string) => [...blogKeys.staff, "list", kind, status] as const,
  staffPost: (id: string) => [...blogKeys.staff, "post", id] as const,
};

function headers(): HeadersInit | undefined {
  const id = browserId();
  return id ? { "X-Browser-Id": id } : undefined;
}

/** Published posts, a page at a time. `kind` is "" for both kinds; `q` filters by title or summary. */
export function usePublicBlog(kind: "" | BlogKind, q: string) {
  return useInfiniteQuery({
    queryKey: blogKeys.list(kind, q),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ page: String(pageParam) });
      if (kind) params.set("kind", kind);
      if (q.trim()) params.set("q", q.trim());
      return apiRequest<BlogPage>(`/api/v1/public/blog/posts?${params.toString()}`, { signal, headers: headers() });
    },
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });
}

export function usePublicBlogPost(id: string) {
  return useQuery({
    queryKey: blogKeys.post(id),
    enabled: id !== "",
    queryFn: ({ signal }) => apiRequest<BlogPost>(`/api/v1/public/blog/posts/${id}`, { signal, headers: headers() }),
  });
}

/** Likes or unlikes a post. The list and the post are refreshed so the count moves at once. */
export function useBlogLike() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, liked }: { id: string; liked: boolean }) =>
      apiRequest<BlogLike>(`/api/v1/public/blog/posts/${id}/like`, { method: liked ? "DELETE" : "PUT", headers: headers() }),
    onSuccess: () => client.invalidateQueries({ queryKey: blogKeys.public }),
  });
}

export function useStaffBlogPosts(kind: string, status: string) {
  return useQuery({
    queryKey: blogKeys.staffList(kind, status),
    queryFn: () => {
      const params = new URLSearchParams();
      if (kind) params.set("kind", kind);
      if (status) params.set("status", status);
      return apiRequest<StaffBlogPost[]>(`/api/v1/staff/blog/posts?${params.toString()}`);
    },
  });
}

export function useStaffBlogPost(id: string | undefined) {
  return useQuery({
    queryKey: blogKeys.staffPost(id ?? ""),
    enabled: !!id,
    queryFn: () => apiRequest<StaffBlogPost>(`/api/v1/staff/blog/posts/${id}`),
  });
}

function useStaffBlogMutation<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: blogKeys.staff }),
  });
}

export function useSaveBlogPost() {
  return useStaffBlogMutation((input: BlogPostInput & { id?: string }) => {
    const { id, ...body } = input;
    return id
      ? apiRequest<StaffBlogPost>(`/api/v1/staff/blog/posts/${id}`, { method: "PUT", body })
      : apiRequest<StaffBlogPost>("/api/v1/staff/blog/posts", { method: "POST", body });
  });
}

export function useBlogPostAction() {
  return useStaffBlogMutation((input: { id: string; action: "publish" | "hide" | "pin" | "unpin" }) => {
    const path = input.action === "unpin" ? "pin" : input.action;
    return apiRequest<StaffBlogPost>(`/api/v1/staff/blog/posts/${input.id}/${path}`, {
      method: "POST",
      body: input.action === "pin" || input.action === "unpin" ? { pinned: input.action === "pin" } : undefined,
    });
  });
}

export function useDeleteBlogPost() {
  return useStaffBlogMutation((id: string) => apiRequest<void>(`/api/v1/staff/blog/posts/${id}`, { method: "DELETE" }));
}

export function useBlogCover() {
  return useStaffBlogMutation(async (input: { id: string; file: File | null }) => {
    if (input.file) {
      const form = new FormData();
      form.append("file", input.file);
      return apiUpload<StaffBlogPost>(`/api/v1/staff/blog/posts/${input.id}/cover`, form, { method: "PUT" });
    }
    return apiRequest<StaffBlogPost>(`/api/v1/staff/blog/posts/${input.id}/cover`, { method: "DELETE" });
  });
}

/** A cover the staff may see in the editor. The image needs the sign-in token, so it is loaded as a blob. */
export function loadStaffCover(path: string): Promise<Blob> {
  return apiBlob(path);
}
