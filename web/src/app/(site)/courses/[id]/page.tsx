import type { Metadata } from "next";
import { CoursePage } from "@/components/lms/student/course-page";
import { apiBaseUrl, siteUrl } from "@/lib/config";

/** What the link preview needs from the public course (`GET /api/v1/lms/courses/{id}`). */
type PreviewCourse = {
  titleEn: string;
  titleBn: string;
  summaryEn: string;
  summaryBn: string;
  coverUrl: string | null;
};

/**
 * The link preview of a course (plan section 10): title, summary and cover, so a shared link shows properly. It reads the public course
 * on the server. Without an address to reach the API (no address set), the page gives no preview and the site's defaults apply. A course
 * that is not public gives no preview either.
 */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const base = apiBaseUrl || siteUrl;
  if (!base) return {};
  try {
    const response = await fetch(`${base}/api/v1/lms/courses/${encodeURIComponent(id)}`, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 300 },
    });
    if (!response.ok) return {};
    const course = (await response.json()) as PreviewCourse;
    const title = course.titleEn || course.titleBn;
    if (!title) return {};
    const description = course.summaryEn || course.summaryBn || undefined;
    // The cover is stored as a path of the API; a shared link needs the full address.
    const images = course.coverUrl ? [new URL(course.coverUrl, base).href] : undefined;
    return { title, description, openGraph: { title, description, images, type: "website" } };
  } catch {
    return {};
  }
}

export default async function Course({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoursePage courseId={id} />;
}
