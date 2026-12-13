"use client";

import { use } from "react";
import { RequireStaff } from "@/lib/auth/guards";
import { BookEditor } from "@/components/shop/admin/catalog/book-editor";

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <BookEditor id={id} />
    </RequireStaff>
  );
}
