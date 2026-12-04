import type { Metadata } from "next";
import { CourseCategoryPage } from "@/components/lms/student/course-category-page";

export const metadata: Metadata = { title: "Courses" };

export default async function CourseCategory({ params }: { params: Promise<{ categoryId: string }> }) {
  const { categoryId } = await params;
  return <CourseCategoryPage categoryId={categoryId} />;
}
