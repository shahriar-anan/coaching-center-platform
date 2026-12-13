"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopTagsPage } from "@/components/shop/admin/catalog/tags-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopTagsPage />
    </RequireStaff>
  );
}
