"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopActivityPage } from "@/components/shop/admin/activity/activity-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN"]}>
      <ShopActivityPage />
    </RequireStaff>
  );
}
