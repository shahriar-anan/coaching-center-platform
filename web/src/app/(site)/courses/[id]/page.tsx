import { CoursePage } from "@/components/lms/student/course-page";

export default async function Course({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoursePage courseId={id} />;
}
