"use client";

import { use } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { StaffOrderDetail } from "@/components/shop/admin/orders/order-detail";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StaffOrderDetail id={id} />
    </RequireStaff>
  );
}
