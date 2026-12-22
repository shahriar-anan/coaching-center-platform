"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { SuccessStoriesList } from "@/components/staff/site/success-stories-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <SuccessStoriesList />
    </RequireStaff>
  );
}
