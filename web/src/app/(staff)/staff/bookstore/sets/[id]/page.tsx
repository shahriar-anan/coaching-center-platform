"use client";

import { use } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { SetEditor } from "@/components/shop/admin/catalog/set-editor";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <SetEditor id={id} />
    </RequireStaff>
  );
}
