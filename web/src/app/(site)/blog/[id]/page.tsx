import type { Metadata } from "next";
import { BlogPostPage } from "@/components/content/blog/blog-post-page";
import { apiBaseUrl, siteUrl } from "@/lib/config";

/** What the link preview needs from a public post (`GET /api/v1/public/blog/posts/{id}`). */
type PreviewPost = {
  card: { title: string; summary: string | null; coverUrl: string | null; kind: string; youtubeId: string | null };
};

/**
 * The link preview of a post (title, summary and cover), so a shared link shows properly on Facebook and WhatsApp. It reads the post on
 * the server. Without an address to reach the API, or for a post that is not public, the site's defaults apply.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const base = apiBaseUrl || siteUrl;
  if (!base) return {};
  try {
    const response = await fetch(`${base}/api/v1/public/blog/posts/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 300 },
    });
    if (!response.ok) return {};
    const { card } = (await response.json()) as PreviewPost;
    if (!card.title) return {};
    const description = card.summary || undefined;
    const images = card.coverUrl ? [new URL(card.coverUrl, base).href] : undefined;
    return { title: card.title, description, openGraph: { title: card.title, description, images, type: "article" } };
  } catch {
    return {};
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BlogPostPage id={id} />;
}
