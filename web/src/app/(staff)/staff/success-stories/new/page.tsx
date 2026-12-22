"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { SuccessStoryEditor } from "@/components/staff/site/success-story-editor";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <SuccessStoryEditor />
    </RequireStaff>
  );
}
