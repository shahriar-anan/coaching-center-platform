"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { ShopCategoriesPage } from "@/components/shop/admin/catalog/categories-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopCategoriesPage />
    </RequireStaff>
  );
}
