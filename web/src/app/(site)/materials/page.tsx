import type { Metadata } from "next";
import { MaterialsPage } from "@/components/content/materials/materials-page";

export const metadata: Metadata = {
  title: "Materials",
  description: "Study PDFs for BJS and Bar Council candidates, open to read or save.",
};

export default function Page() {
  return <MaterialsPage />;
}
