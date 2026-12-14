"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StaffBooksList } from "@/components/shop/admin/catalog/books-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StaffBooksList />
    </RequireStaff>
  );
}
