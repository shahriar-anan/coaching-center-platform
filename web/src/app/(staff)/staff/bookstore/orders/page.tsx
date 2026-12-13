"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StaffOrdersList } from "@/components/shop/admin/orders/orders-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StaffOrdersList />
    </RequireStaff>
  );
}
