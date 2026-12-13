import { notFound } from "next/navigation";
import { shopEnabled } from "@/lib/config";

/** The bookstore's staff pages: 404 while the switch is off. */
export default function StaffBookstoreLayout({ children }: { children: React.ReactNode }) {
  if (!shopEnabled) {
    notFound();
  }
  return children;
}
