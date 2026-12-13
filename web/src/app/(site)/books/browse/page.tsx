import { Suspense } from "react";
import type { Metadata } from "next";
import { BrowsePage } from "@/components/shop/store/browse-page";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Browse books" };

/** The page reads the address, so it sits inside a Suspense boundary for the static build. */
export default function Page() {
  return (
    <Suspense fallback={<Skeleton variant="card" count={3} />}>
      <BrowsePage />
    </Suspense>
  );
}
