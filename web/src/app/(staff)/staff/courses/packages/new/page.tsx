"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { CoursePackageEditorPage } from "@/components/lms/staff/course-packages-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <CoursePackageEditorPage />
    </RequireStaff>
  );
}
