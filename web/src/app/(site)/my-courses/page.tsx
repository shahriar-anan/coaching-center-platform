import { Suspense } from "react";
import type { Metadata } from "next";
import { MyCoursesPage } from "@/components/lms/student/my-courses-page";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "My courses" };

/** The sign-in guard reads the URL, so the page sits inside a Suspense boundary for the static build. */
export default function MyCourses() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={2} />}>
      <MyCoursesPage />
    </Suspense>
  );
}
