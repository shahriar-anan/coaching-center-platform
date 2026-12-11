"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { Skeleton } from "@/components/ui/skeleton";
import { BlogStaffEditor } from "@/components/content/blog/blog-staff-editor";

function NewPost() {
  const kind = useSearchParams().get("kind") ?? undefined;
  return <BlogStaffEditor kindParam={kind} />;
}

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <Suspense fallback={<Skeleton variant="card" count={2} />}>
        <NewPost />
      </Suspense>
    </RequireStaff>
  );
}
