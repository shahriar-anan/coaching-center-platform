"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { MaterialsStaffEditor } from "@/components/content/materials/materials-staff-editor";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <MaterialsStaffEditor />
    </RequireStaff>
  );
}
