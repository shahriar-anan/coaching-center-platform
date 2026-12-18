import { FolderOpen } from "lucide-react";
import { Breadcrumbs, type Crumb } from "@/components/ui/breadcrumbs";

/**
 * The header of an exam or course category page: a mid-blue band with the breadcrumbs, a folder tile and the category name.
 * The text is white on the band in both themes (the band is darker in dark mode), so it keeps its contrast.
 */
export function CategoryHeader({ title, breadcrumbs }: { title: string; breadcrumbs: Crumb[] }) {
  return (
    <header className="mb-6 flex items-center gap-4 rounded-card bg-[linear-gradient(135deg,#315a96,#4a7bb8)] px-5 py-4 text-white dark:bg-[linear-gradient(135deg,#1c3558,#2b4d7d)]">
      <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-control bg-white/20">
        <FolderOpen className="size-5" />
      </span>
      <div className="grid min-w-0 gap-0.5">
        <Breadcrumbs items={breadcrumbs} onBand />
        <h1 className="text-title tracking-tight break-words">{title}</h1>
      </div>
    </header>
  );
}
