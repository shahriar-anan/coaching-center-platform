"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StockPage } from "@/components/shop/admin/catalog/stock-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StockPage />
    </RequireStaff>
  );
}
