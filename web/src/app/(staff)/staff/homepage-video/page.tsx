"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/ui/skeleton";
import { HomepageVideoSettings } from "@/components/staff/site/homepage-video-settings";
import { RequireStaff } from "@/lib/auth/guards";

/** The homepage video, set by the Master Admin only (12 Dec 2026). Other staff are sent back to the admin home, as on System status. */
export default function StaffHomepageVideoPage() {
  return (
    <Suspense fallback={<Skeleton variant="rows" count={3} />}>
      <RequireStaff roles={["MASTER_ADMIN"]} notFound={<BackToStaffHome />}>
        <HomepageVideoSettings />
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
