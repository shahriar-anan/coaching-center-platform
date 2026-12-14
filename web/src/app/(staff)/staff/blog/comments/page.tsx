"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { BlogCommentsStaff } from "@/components/content/blog/blog-comments-staff";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <BlogCommentsStaff />
    </RequireStaff>
  );
}
