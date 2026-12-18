"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useLocale } from "@/i18n/locale-context";
import { bookParams, useBooks, type BookFilters } from "@/lib/api/shop/store";
import { FilterPanel } from "./browse-filters";

/**
 * The home's "Filters" (PLAN L3): the browse page's filter in a sheet. Ticks are counted live; "Show N books" opens the browse page with
 * them. The books are asked for only while the sheet is open.
 */
export function HomeFilter() {
  const { t } = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<BookFilters>({});
  return (
    <>
      <Button variant="secondary" size="lg" onClick={() => setOpen(true)} className="shrink-0">
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        {t("shopStore.browse.filters")}
      </Button>
      {open ? <FilterSheet filters={filters} onChange={setFilters} onClose={() => setOpen(false)} onShow={() => router.push(`/books/browse?${bookParams(filters).toString()}`)} /> : null}
    </>
  );
}

function FilterSheet({ filters, onChange, onClose, onShow }: { filters: BookFilters; onChange: (next: BookFilters) => void; onClose: () => void; onShow: () => void }) {
  const { t } = useLocale();
  const books = useBooks(filters);
  const first = books.data?.pages[0];
  return (
    <Sheet open onOpenChange={(next) => (next ? undefined : onClose())} title={t("shopStore.browse.filters")}>
      <div className="grid gap-4">
        <FilterPanel filters={filters} facets={first?.facets} onChange={onChange} />
        <Button fullWidth loading={books.isFetching && !first} onClick={onShow}>
          {t("shopStore.browse.showBooks", { count: first?.total ?? 0 })}
        </Button>
      </div>
    </Sheet>
  );
}
