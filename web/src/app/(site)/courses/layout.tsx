import { notFound } from "next/navigation";
import { coursesEnabled } from "@/lib/config";

/** Online courses (stage U): while the courses switch is off, every course address answers 404, as the pages did not exist. */
export default function CoursesLayout({ children }: { children: React.ReactNode }) {
  if (!coursesEnabled) {
    notFound();
  }
  return children;
}
