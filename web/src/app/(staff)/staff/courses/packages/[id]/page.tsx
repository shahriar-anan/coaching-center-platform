"use client";

import { useParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { CoursePackageEditorPage } from "@/components/lms/staff/course-packages-page";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <CoursePackageEditorPage id={id} />
    </RequireStaff>
  );
}
