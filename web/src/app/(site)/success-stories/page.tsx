import type { Metadata } from "next";
import { Suspense } from "react";
import { StoriesPage } from "@/components/content/stories/stories-page";

export const metadata: Metadata = {
  title: "Success Stories",
  description: "Former SYMAM LAW students who became judges and advocates, in their own words.",
};

export default function SuccessStoriesPage() {
  return (
    <Suspense fallback={null}>
      <StoriesPage />
    </Suspense>
  );
}
