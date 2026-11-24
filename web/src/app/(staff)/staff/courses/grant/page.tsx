import { Suspense } from "react";
import { GrantPage } from "@/components/lms/staff/grant-page";
import { Skeleton } from "@/components/ui/skeleton";

/** The grant form reads `?course=` from the URL, so it sits inside a Suspense boundary for the static build. */
export default function StaffGrant() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={3} />}>
      <GrantPage />
    </Suspense>
  );
}
