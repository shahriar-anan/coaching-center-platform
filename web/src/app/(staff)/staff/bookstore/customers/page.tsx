"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopCustomers } from "@/components/shop/admin/orders/customers-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopCustomers />
    </RequireStaff>
  );
}
