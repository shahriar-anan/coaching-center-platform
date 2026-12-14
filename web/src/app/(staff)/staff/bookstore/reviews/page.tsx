"use client";

import { RequireStaff } from "@/lib/auth/guards";
import { StaffReviewsPage } from "@/components/shop/admin/catalog/reviews-page";

export default function Page() {
  return (
    <RequireStaff roles={["MASTER_ADMIN", "SYSTEM_ADMIN"]}>
      <StaffReviewsPage />
    </RequireStaff>
  );
}
