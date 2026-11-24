import type { Metadata } from "next";
import { CourseCatalogPage } from "@/components/lms/student/catalog-page";

export const metadata: Metadata = { title: "Courses" };

export default function Courses() {
  return <CourseCatalogPage />;
}
