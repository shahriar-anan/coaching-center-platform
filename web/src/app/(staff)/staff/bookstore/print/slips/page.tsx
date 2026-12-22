"use client";

import { Suspense } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { SlipsPrintPage } from "@/components/shop/admin/print/slips-print-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <Suspense fallback={null}>
        <SlipsPrintPage />
      </Suspense>
    </RequireStaff>
  );
}
