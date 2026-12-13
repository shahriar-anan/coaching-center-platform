"use client";

import { use } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { ShopCustomerDetail } from "@/components/shop/admin/orders/customer-detail";

export default function Page({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <ShopCustomerDetail userId={userId} />
    </RequireStaff>
  );
}
