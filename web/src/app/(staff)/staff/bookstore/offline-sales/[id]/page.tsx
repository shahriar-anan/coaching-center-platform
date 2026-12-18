"use client";

import { use } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { OfflineSaleDetail } from "@/components/shop/admin/offline/offline-sale-detail";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <OfflineSaleDetail id={id} />
    </RequireStaff>
  );
}
