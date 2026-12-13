import { Suspense } from "react";
import type { Metadata } from "next";
import { MyBookOrder } from "@/components/shop/buy/order-page";
import { Skeleton } from "@/components/ui/skeleton";
import { RequireStudent } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Book order" };

/** The sign-in guard reads the address, so it sits inside a Suspense boundary for the static build. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<Skeleton variant="card" count={2} />}>
      <RequireStudent>
        <MyBookOrder id={id} />
      </RequireStudent>
    </Suspense>
  );
}
