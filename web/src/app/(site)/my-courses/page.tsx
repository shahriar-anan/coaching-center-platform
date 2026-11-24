import type { Metadata } from "next";
import { MyCoursesPage } from "@/components/lms/student/my-courses-page";

export const metadata: Metadata = { title: "My courses" };

export default function MyCourses() {
  return <MyCoursesPage />;
}
