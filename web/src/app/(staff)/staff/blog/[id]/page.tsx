"use client";

import { useParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { BlogStaffEditor } from "@/components/content/blog/blog-staff-editor";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <BlogStaffEditor id={id} />
    </RequireStaff>
  );
}
