"use client";

import { useParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { SuccessStoryEditor } from "@/components/staff/site/success-story-editor";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <SuccessStoryEditor id={id} />
    </RequireStaff>
  );
}
