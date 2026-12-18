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
  /** The optional writer name; null unless the post has one (articles only). */
  writerName: string | null;
  youtubeId: string | null;
  coverUrl: string | null;
  pinned: boolean;
  publishedAt: string | null;
  likeCount: number;
  /** The real view count. Show it with `shownCount`. */
  viewCount: number;
  liked: boolean;
  readMinutes: number | null;
};

/** A blog category (one flat, optional list). `nameBn` is null when none was given; show `categoryName`. `postCount` counts published posts on the public list and all posts for staff. */
export type BlogCategory = { id: string; nameEn: string; nameBn: string | null; postCount: number };

/** The category's name in the reader's language: Bangla when there is one, else English. */
export function categoryName(category: Pick<BlogCategory, "nameEn" | "nameBn">, locale: "en" | "bn"): string {
  return locale === "bn" && category.nameBn ? category.nameBn : category.nameEn;
}

export type BlogPost = { card: BlogCard; body: string | null };
export type BlogPage = { items: BlogCard[]; hasMore: boolean };
export type BlogLike = { liked: boolean; likeCount: number };
export type BlogViews = { viewCount: number };

/** A post as the staff screens show it. */
export type StaffBlogPost = {
  id: string;
  kind: BlogKind;
  language: BlogLanguage;
  title: string;
  summary: string | null;
  writerName: string | null;
  body: string | null;
  youtubeId: string | null;
  coverUrl: string | null;
  status: BlogStatus;
  pinned: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  viewCount: number;
  /** The post's category, or null for none. */
  categoryId: string | null;
};

export type BlogPostInput = {
  kind: BlogKind;
  language: BlogLanguage;
  title: string;
  summary: string | null;
  body: string | null;
  youtubeUrl: string | null;
  writerName?: string | null;
  /** The category, or null for none. */
  categoryId?: string | null;
};

/** Likes and views are shown with this many added to the real number. The stored numbers do not change. */
export const SHOWN_COUNT_BASE = 100;

/** The number a visitor sees for a real like or view count. */
export function shownCount(n: number) {
  return n + SHOWN_COUNT_BASE;
}

export const blogKeys = {
  public: ["blog", "public"] as const,
  list: (kind: string, q: string, categoryId: string) => [...blogKeys.public, "list", kind, q, categoryId] as const,
  categories: ["blog", "public", "categories"] as const,
  staffCategories: ["blog", "staff", "categories"] as const,
  post: (id: string) => [...blogKeys.public, "post", id] as const,
  staff: ["blog", "staff"] as const,
  staffList: (kind: string, status: string) => [...blogKeys.staff, "list", kind, status] as const,
  staffPost: (id: string) => [...blogKeys.staff, "post", id] as const,
  comments: (postId: string) => [...blogKeys.public, "comments", postId] as const,
  staffComments: (status: string) => [...blogKeys.staff, "comments", status] as const,
};

function headers(): HeadersInit | undefined {
  const id = browserId();
  return id ? { "X-Browser-Id": id } : undefined;
}

/** Published posts, a page at a time. `kind` is "" for both kinds; `q` filters by title or summary; `categoryId` is "" for all. */
export function usePublicBlog(kind: "" | BlogKind, q: string, categoryId = "") {
  return useInfiniteQuery({
    queryKey: blogKeys.list(kind, q, categoryId),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ page: String(pageParam) });
      if (kind) params.set("kind", kind);
      if (q.trim()) params.set("q", q.trim());
      if (categoryId) params.set("categoryId", categoryId);
      return apiRequest<BlogPage>(`/api/v1/public/blog/posts?${params.toString()}`, { signal, headers: headers() });
    },
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });
}

/** The categories that have a published post, for the filter beside the search. */
export function usePublicBlogCategories() {
  return useQuery({
    queryKey: blogKeys.categories,
    staleTime: 60_000,
    queryFn: ({ signal }) => apiRequest<BlogCategory[]>("/api/v1/public/blog/categories", { signal }),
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

/**
 * Counts one view of a post: each open of the post page and each press of Play. Fire and forget: nothing waits for it, a
 * failure is ignored, and nothing is shown. The post's cached count is set to the saved number.
 */
export function useCountView(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<BlogViews>(`/api/v1/public/blog/posts/${id}/view`, { method: "POST" }),
    onSuccess: (views) => {
      client.setQueryData<BlogPost>(blogKeys.post(id), (old) =>
        old ? { ...old, card: { ...old.card, viewCount: views.viewCount } } : old,
      );
    },
    onError: () => undefined,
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

/** Every category with its post count, for the editor's picker and the category manager. */
export function useStaffBlogCategories() {
  return useQuery({
    queryKey: blogKeys.staffCategories,
    queryFn: () => apiRequest<BlogCategory[]>("/api/v1/staff/blog/categories"),
  });
}

/** Adds a category, or renames one when `id` is given. The API answers 400 on `nameEn` when the name is taken. */
export function useSaveBlogCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { id?: string; nameEn: string; nameBn: string | null }) => {
      const { id, ...body } = input;
      return id
        ? apiRequest<BlogCategory>(`/api/v1/staff/blog/categories/${id}`, { method: "PUT", body })
        : apiRequest<BlogCategory>("/api/v1/staff/blog/categories", { method: "POST", body });
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ["blog"] }),
  });
}

/** Deletes a category; its posts stay, with no category. */
export function useDeleteBlogCategory() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/v1/staff/blog/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["blog"] }),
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

/** A comment on the post page. `staff` marks the centre's team; `mine` is the signed-in reader's own. */
export type BlogComment = {
  id: string;
  parentId: string | null;
  authorName: string;
  staff: boolean;
  mine: boolean;
  body: string;
  createdAt: string;
  replies: BlogComment[];
};

export type BlogCommentPage = { items: BlogComment[]; hasMore: boolean; total: number };

export type CommentStatus = "VISIBLE" | "HIDDEN";

export type StaffBlogComment = {
  id: string;
  postId: string;
  postTitle: string;
  parentId: string | null;
  authorName: string;
  authorRole: string;
  body: string;
  status: CommentStatus;
  createdAt: string;
};

export type StaffBlogCommentPage = { items: StaffBlogComment[]; hasMore: boolean };

/** The longest comment the server takes. */
export const COMMENT_MAX = 2000;

/** The shown comments of a post: 20 top-level comments a page, each with its replies. */
export function useBlogComments(postId: string) {
  return useInfiniteQuery({
    queryKey: blogKeys.comments(postId),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      apiRequest<BlogCommentPage>(`/api/v1/public/blog/posts/${postId}/comments?page=${pageParam}`, { signal }),
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });
}

/** Writes a comment, or a reply when `parentId` is set. Needs a sign-in. */
export function usePostComment(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { body: string; parentId: string | null }) =>
      apiRequest<BlogComment>(`/api/v1/blog/posts/${postId}/comments`, { method: "POST", body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: blogKeys.comments(postId) }),
  });
}

/** Deletes the reader's own comment. */
export function useDeleteOwnComment(postId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<void>(`/api/v1/blog/comments/${id}`, { method: "DELETE" }),
    onSuccess: () => client.invalidateQueries({ queryKey: blogKeys.comments(postId) }),
  });
}

/** Every comment for the staff, newest first, 50 a page. `status` is "" for both. */
export function useStaffBlogComments(status: "" | CommentStatus) {
  return useInfiniteQuery({
    queryKey: blogKeys.staffComments(status),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ page: String(pageParam) });
      if (status) params.set("status", status);
      return apiRequest<StaffBlogCommentPage>(`/api/v1/staff/blog/comments?${params.toString()}`, { signal });
    },
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length : undefined),
  });
}

/** Hides, shows or deletes a comment from the staff list. */
export function useStaffCommentAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: "hide" | "show" | "delete" }) =>
      action === "delete"
        ? apiRequest<void>(`/api/v1/staff/blog/comments/${id}`, { method: "DELETE" })
        : apiRequest<void>(`/api/v1/staff/blog/comments/${id}/${action}`, { method: "POST" }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: blogKeys.staff });
      void client.invalidateQueries({ queryKey: blogKeys.public });
    },
  });
}
