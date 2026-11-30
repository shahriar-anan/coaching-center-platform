"use client";

import { use } from "react";
import { CourseEditor } from "@/components/lms/staff/course-editor";

export default function StaffCourse({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CourseEditor id={id} />;
}
