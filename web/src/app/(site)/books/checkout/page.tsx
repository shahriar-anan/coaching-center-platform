import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckoutPage } from "@/components/shop/buy/checkout-page";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireStudent } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Checkout" };

/** The sign-in guard reads the address, so it sits inside a Suspense boundary for the static build. */
export default function Page() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={2} />}>
      <RequireStudent>
        <CheckoutPage />
      </RequireStudent>
    </Suspense>
  );
}
