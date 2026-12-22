"use client";

import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PrintArea } from "@/components/ui/print-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { useSlips, type SlipQuery } from "@/lib/api/shop/slips";
import type { Slip, SlipSheet } from "@/lib/api/shop/types";
import { code128Svg, isCode128B } from "./code128";

/** How many contents rows fit on the sheet; the rest are counted in one "+N more" row. */
const MAX_CONTENT_ROWS = 12;

/*
 * One slip per A4 page: the sheet is the page less its 12 mm margins (186 × 273 mm). Each slip breaks after itself, so many slips
 * print as many pages. The page prints on its own: the print rules in globals.css hide everything but the print area.
 */
const SHEET_CSS = "@page { size: A4; margin: 12mm; } .slip-sheet { break-after: page; } .slip-sheet:last-child { break-after: auto; }";

/** The sale or the orders named in the address. A sale wins when both are given. */
function queryFromAddress(params: URLSearchParams): SlipQuery {
  const sale = params.get("sale")?.trim() ?? "";
  if (sale) return { sale };
  const orders = (params.get("orders") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  return { orders };
}

/** The courier slips named in the address, one per A4 page, with the print button. Refusals from the API show in words. */
export function SlipsPrintPage() {
  const { t } = useLocale();
  const errorText = useShopErrorText();
  const params = useSearchParams();
  const query = queryFromAddress(params);
  const chosen = Boolean(query.sale) || (query.orders?.length ?? 0) > 0;
  const slips = useSlips(query);
  const sheet = slips.data;
  const count = sheet?.slips.length ?? 0;

  return (
    <div className="grid gap-4">
      <style>{SHEET_CSS}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="grid gap-0.5">
          <h1 className="text-title font-extrabold text-text">{t("shopSlips.title")}</h1>
          {sheet ? <p className="text-meta tabular-nums text-muted">{t("shopSlips.count", { count })}</p> : null}
        </div>
        <Button onClick={() => window.print()} disabled={count === 0}>
          {t("shopSlips.print")}
        </Button>
      </div>

      {!chosen ? <p className="rounded-card border border-dashed border-border bg-card p-6 text-center text-muted print:hidden">{t("shopSlips.noneChosen")}</p> : null}

      {chosen && slips.isPending ? <Skeleton variant="card" count={1} /> : null}

      {chosen && slips.isError && !sheet ? (
        <div className="print:hidden">
          <ErrorState onRetry={() => void slips.refetch()} message={errorText(slips.error)} />
        </div>
      ) : null}

      {sheet && count === 0 ? <p className="rounded-card border border-dashed border-border bg-card p-6 text-center text-muted print:hidden">{t("shopSlips.empty")}</p> : null}

      {sheet && count > 0 ? (
        <div className="overflow-x-auto">
          <PrintArea>
            {sheet.slips.map((slip) => (
              <SlipView key={slip.code} sheet={sheet} slip={slip} />
            ))}
          </PrintArea>
        </div>
      ) : null}
    </div>
  );
}

/** One slip: the code and its barcode, the sender, the recipient in the largest type, the money to collect, the courier and the contents. */
function SlipView({ sheet, slip }: { sheet: SlipSheet; slip: Slip }) {
  const { t } = useLocale();
  const { formatDate, formatMoney, formatNumber } = useFormat();
  const shown = slip.lines.slice(0, MAX_CONTENT_ROWS);
  const more = slip.lines.length - shown.length;
  const place = [slip.recipient.area, slip.recipient.district].filter((part) => part && part.length > 0).join(", ");

  return (
    <section
      className="slip-sheet mx-auto grid h-[273mm] w-[186mm] max-w-none grid-rows-[auto_auto_auto_auto_auto_1fr_auto] gap-[4mm] overflow-hidden bg-white text-black"
      aria-label={slip.code}
    >
      {/* Brand line, the code large with its barcode, and the date. */}
      <header className="grid gap-2 border-b-2 border-black pb-2">
        <div className="flex items-center justify-between gap-3">
          {/* The logo is decoration here: the sender's name is printed next to it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/SYMAM_LAW_logo.svg" alt="" className="h-10 w-auto" />
          <p className="text-[13px] font-bold">{sheet.sender.name}</p>
        </div>
        <div className="flex items-end justify-between gap-4">
          <div className="grid gap-1">
            <p className="text-[30px] font-black leading-none tabular-nums">{slip.code}</p>
            <p className="text-[12px] tabular-nums">
              {t("shopSlips.date")}: {formatDate(slip.date, { year: "always" })}
            </p>
          </div>
          {isCode128B(slip.code) ? (
            <div className="h-[22mm] w-[72mm]">
              {/* The markup holds numbers only (code128Svg), so nothing from the text is drawn as HTML. */}
              <div className="h-full w-full" dangerouslySetInnerHTML={{ __html: code128Svg(slip.code) }} />
            </div>
          ) : null}
        </div>
      </header>

      {/* From and to: the sender small, the recipient in the largest type on the page. */}
      <div className="grid gap-3">
        <div className="border border-black p-2 text-[12px] leading-snug">
          <p className="font-bold">{t("shopSlips.from")}</p>
          <p>{sheet.sender.name}</p>
          {sheet.sender.phone ? <p className="tabular-nums">{sheet.sender.phone}</p> : null}
          {sheet.sender.address ? <p className="whitespace-pre-line">{sheet.sender.address}</p> : null}
        </div>
        <div className="grid gap-1 border-2 border-black p-4">
          <p className="text-[12px] font-bold">{t("shopSlips.to")}</p>
          <p className="text-[26px] font-black leading-tight">{slip.recipient.name}</p>
          <p className="text-[20px] font-bold tabular-nums">{slip.recipient.phone}</p>
          {slip.recipient.addressLine ? <p className="whitespace-pre-line text-[18px] leading-snug">{slip.recipient.addressLine}</p> : null}
          {place ? <p className="text-[18px] leading-snug">{place}</p> : null}
        </div>
      </div>

      {/* The money: a heavy box, the amount to collect or the word that nothing is due. */}
      <div className="border-4 border-black p-3 text-center">
        {slip.collect > 0 ? (
          <p className="text-[22px] font-black tabular-nums">
            {t("shopSlips.collectOnDelivery")} {formatMoney(slip.collect) ?? ""}
          </p>
        ) : (
          <p className="text-[18px] font-bold">{t("shopSlips.paid")}</p>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-2 text-[13px]">
        <div className="grid gap-0.5">
          <dt className="font-bold">{t("shopSlips.courier")}</dt>
          <dd>{slip.courierName ?? t("shopSlips.noCourier")}</dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="font-bold">{t("shopSlips.weight")}</dt>
          <dd className="tabular-nums">
            {slip.weightGrams != null ? t("shopSlips.grams", { count: formatNumber(slip.weightGrams) }) : "—"}
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="font-bold">{t("shopSlips.copies")}</dt>
          <dd className="tabular-nums">{slip.copies}</dd>
        </div>
      </dl>

      <div className="grid content-start gap-1">
        <p className="text-[12px] font-bold">{t("shopSlips.contents")}</p>
        <table className="w-full border-collapse text-[12px] leading-snug">
          <thead>
            <tr className="border-b border-black text-start">
              <th className="py-1 text-start font-bold">{t("shopSlips.bookTitle")}</th>
              <th className="py-1 text-end font-bold">{t("shopSlips.qty")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((line, index) => (
              <tr key={`${line.title}-${index}`} className="border-b border-black/40">
                <td className="py-1">{line.title}</td>
                <td className="py-1 text-end tabular-nums">{line.qty}</td>
              </tr>
            ))}
            {more > 0 ? (
              <tr>
                <td colSpan={2} className="py-1 text-start">
                  {t("shopSlips.more", { count: formatNumber(more) })}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <p className="text-center text-[12px] font-bold">{t("shopSlips.footer")}</p>
    </section>
  );
}
