import { CoursePackagePage } from "@/components/lms/student/course-package-page";

export default async function CoursePackage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CoursePackagePage packageId={id} />;
}
