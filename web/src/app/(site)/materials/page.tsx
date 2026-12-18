import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MaterialsPage } from "@/components/content/materials/materials-page";
import { FREE_BOOKS } from "@/components/shop/kit/shop-text";
import { shopEnabled } from "@/lib/config";

export const metadata: Metadata = {
  title: "Materials",
  description: "Study PDFs for BJS and Bar Council candidates, open to read or save.",
};

export default function Page() {
  // With the bookstore on, the free PDFs are the Library's "Free Books" filter (PLAN K2).
  if (shopEnabled) redirect(FREE_BOOKS);
  return <MaterialsPage />;
}
