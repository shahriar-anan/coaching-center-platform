"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { MaterialsStaffList } from "@/components/content/materials/materials-staff-list";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <MaterialsStaffList />
    </RequireStaff>
  );
}
