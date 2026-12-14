/**
 * The blog's follow links (blog and materials plan, 3.1). The client has not sent them yet: until a link is set here, its button
 * shows "Link coming soon" and does nothing. Setting one is a one-line change.
 */
export const FOLLOW_LINKS: { youtube: string | null; facebook: string | null } = {
  youtube: null,
  facebook: null,
};

/** The address a post shares: the YouTube video for a video post, or the article's own page. */
export function shareTarget(kind: "ARTICLE" | "VIDEO", id: string, youtubeId: string | null, base: string): string {
  if (kind === "VIDEO" && youtubeId) {
    return `https://www.youtube.com/watch?v=${youtubeId}`;
  }
  return `${base}/blog/${id}`;
}

/** The share pages of the networks that need no API key. */
export function shareLinks(url: string, text: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${u}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
    x: `https://twitter.com/intent/tweet?url=${u}&text=${t}`,
    linkedin: `https://www.linkedin.com/sharing/share-offer?url=${u}`,
    telegram: `https://t.me/share/url?url=${u}&text=${t}`,
  };
}

/** The YouTube thumbnail of a video, 4:3 with black bars: the frame crops them away. */
export function youtubeThumb(youtubeId: string): string {
  return `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`;
}

/** A date for a post, in the page's language and Dhaka time, as "12 December 2026" or "১২ ডিসেম্বর ২০২৬". */
export function postDate(iso: string | null, locale: "en" | "bn"): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Dhaka",
  }).format(new Date(iso));
}
