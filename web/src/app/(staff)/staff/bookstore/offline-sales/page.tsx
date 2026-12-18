"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { OfflineSalesPage } from "@/components/shop/admin/offline/offline-sales-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <OfflineSalesPage />
    </RequireStaff>
  );
}
