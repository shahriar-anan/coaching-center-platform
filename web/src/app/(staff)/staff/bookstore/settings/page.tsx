"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopSettingsPage } from "@/components/shop/admin/orders/settings-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopSettingsPage />
    </RequireStaff>
  );
}
