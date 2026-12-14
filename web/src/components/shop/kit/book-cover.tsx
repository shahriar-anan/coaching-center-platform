"use client";

import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";
import { shopSrc } from "@/lib/api/shop/client";

/**
 * A book's cover in a 2:3 frame. Until a picture is uploaded it draws a cover from the title and writers, so a shelf never shows
 * holes. Give it a width; the height follows.
 */
export function BookCover({ src, title, writers, className }: { src?: string | null; title: string; writers?: string; className?: string }) {
  const { t } = useLocale();
  return (
    <div className={cn("@container relative aspect-[2/3] w-full overflow-hidden rounded-control bg-band text-on-band shadow-elev-1", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shopSrc(src)} alt={t("shopCommon.coverAlt", { title })} loading="lazy" className={cn("absolute inset-0 size-full object-cover", fx.zoomImage)} />
      ) : (
        <div role="img" aria-label={t("shopCommon.coverAlt", { title })} className="absolute inset-0 bg-gradient-to-br from-band via-band to-accent/70">
          <span aria-hidden="true" className="absolute inset-y-0 start-2 w-px bg-on-band/25" />
          {/* The text follows the cover's own width: small covers show the title only, in small type. */}
          <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center gap-2 overflow-hidden p-1.5 text-center @[7rem]:p-3">
            <span className="line-clamp-4 max-w-full break-words text-[0.625rem] font-bold leading-tight @[7rem]:text-label @[7rem]:leading-snug">{title}</span>
            {writers ? <span className="hidden max-w-full text-meta text-on-band/80 @[7rem]:line-clamp-2">{writers}</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}
