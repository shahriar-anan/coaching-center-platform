"use client";

import { useParams } from "next/navigation";
import { RequireStaff } from "@/lib/auth/guards";
import { MaterialsStaffEditor } from "@/components/content/materials/materials-staff-editor";

export default function Page() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <MaterialsStaffEditor id={id} />
    </RequireStaff>
  );
}
