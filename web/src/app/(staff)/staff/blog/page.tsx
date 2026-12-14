"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { BlogStaffList } from "@/components/content/blog/blog-staff-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <BlogStaffList />
    </RequireStaff>
  );
}
