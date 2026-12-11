"use client";

import { useParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { CourseCategoryFormPage } from "@/components/lms/staff/course-category-form";

/** Edit one course category, with its subcategories under it. */
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <CourseCategoryFormPage id={id} />
    </RequireStaff>
  );
}
