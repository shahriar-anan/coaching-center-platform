"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { DiscountsPage } from "@/components/shop/admin/catalog/discounts-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <DiscountsPage />
    </RequireStaff>
  );
}
