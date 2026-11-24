import type { Metadata } from "next";
import { ExamsDoorPage } from "@/components/student/catalog/exams-door-page";

export const metadata: Metadata = { title: "Exams" };

export default function Exams() {
  return <ExamsDoorPage />;
}
