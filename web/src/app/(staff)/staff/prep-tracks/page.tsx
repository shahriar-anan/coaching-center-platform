"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { PrepTracksEditor } from "@/components/staff/site/prep-tracks-editor";
import { RequireStaff } from "@/lib/auth/guards";

/** The homepage's "What are you preparing for?" section, set by the Master Admin only. Other staff are sent back to the admin home. */
export default function StaffPrepTracksPage() {
  return (
    <Suspense fallback={<Skeleton variant="rows" count={3} />}>
      <RequireStaff roles={["MASTER_ADMIN"]} notFound={<BackToStaffHome />}>
        <PrepTracksEditor />
      </RequireStaff>
    </Suspense>
  );
}

function BackToStaffHome() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/staff");
  }, [router]);
  return null;
}
