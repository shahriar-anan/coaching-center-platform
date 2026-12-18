"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { OfflineCashPage } from "@/components/shop/admin/offline/offline-cash-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <OfflineCashPage />
    </RequireStaff>
  );
}
