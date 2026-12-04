import type { Metadata } from "next";
import { CoursesDoorPage } from "@/components/lms/student/courses-door-page";

export const metadata: Metadata = { title: "Courses" };

export default function Courses() {
  return <CoursesDoorPage />;
}
