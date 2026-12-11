"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseCategoryFormPage } from "@/components/lms/staff/course-category-form";

/** A new course category. `?parent=<id>` (from a row's "New subcategory") sets its parent. */
function NewCourseCategory() {
  const parent = useSearchParams().get("parent");
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <CourseCategoryFormPage initialParentId={parent} />
    </RequireStaff>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Skeleton variant="card" />}>
      <NewCourseCategory />
    </Suspense>
  );
}
