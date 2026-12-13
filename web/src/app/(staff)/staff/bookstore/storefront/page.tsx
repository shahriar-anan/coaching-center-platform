"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StorefrontPage } from "@/components/shop/admin/catalog/storefront-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StorefrontPage />
    </RequireStaff>
  );
}
