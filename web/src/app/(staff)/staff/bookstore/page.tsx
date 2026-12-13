"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopOverview } from "@/components/shop/admin/orders/overview-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopOverview />
    </RequireStaff>
  );
}
