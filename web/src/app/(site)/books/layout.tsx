import { notFound } from "next/navigation";
import { shopEnabled } from "@/lib/config";

/** The bookstore: while its switch is off, every book address answers 404, as the pages did not exist. */
export default function BooksLayout({ children }: { children: React.ReactNode }) {
  if (!shopEnabled) {
    notFound();
  }
  return children;
}
