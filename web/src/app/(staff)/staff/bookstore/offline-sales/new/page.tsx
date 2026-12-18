"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { OfflineSaleForm } from "@/components/shop/admin/offline/offline-sale-form";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <OfflineSaleForm />
    </RequireStaff>
  );
}
