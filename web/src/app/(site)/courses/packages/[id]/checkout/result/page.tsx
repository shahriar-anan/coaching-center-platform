import { CoursePackageResultPage } from "@/components/lms/student/course-package-page";

/** Where the payment provider sends the student back after paying for a course package. */
export default async function Result({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tran?: string }>;
}) {
  const { id } = await params;
  const { tran } = await searchParams;
  return <CoursePackageResultPage packageId={id} tranId={tran ?? ""} />;
}
