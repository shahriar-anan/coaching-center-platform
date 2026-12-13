"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StaffSetsList } from "@/components/shop/admin/catalog/sets-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StaffSetsList />
    </RequireStaff>
  );
}
