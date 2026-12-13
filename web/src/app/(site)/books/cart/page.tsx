import { Suspense } from "react";
import type { Metadata } from "next";
import { CartPage } from "@/components/shop/buy/cart-page";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Cart" };

/** The page reads the address, so it sits inside a Suspense boundary for the static build. */
export default function Page() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={3} />}>
      <CartPage />
    </Suspense>
  );
}
