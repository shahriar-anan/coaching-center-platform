"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopWritersPage } from "@/components/shop/admin/catalog/writers-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopWritersPage />
    </RequireStaff>
  );
}
