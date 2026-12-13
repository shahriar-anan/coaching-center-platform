"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { BookImport } from "@/components/shop/admin/catalog/book-import";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <BookImport />
    </RequireStaff>
  );
}
