"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import type { DeletePreview } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type Props = {
  open: boolean;
  onClose: () => void;
  kind: "sale" | "order";
  preview: DeletePreview | undefined;
  loading: boolean;
  onConfirm: (restock: boolean) => Promise<void>;
};

/**
 * Deletes an offline sale or an online order for good. The tick to put the copies still out back in stock starts on; with nothing
 * out there is no tick. Closes itself when the delete works; a refusal stays on screen.
 */
export function DeleteRecordDialog({ open, onClose, kind, preview, loading, onConfirm }: Props) {
  const { t } = useLocale();
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t(kind === "sale" ? "shopReturns.deleteSaleTitle" : "shopReturns.deleteOrderTitle")}
      description={t(kind === "sale" ? "shopReturns.deleteSaleBody" : "shopReturns.deleteOrderBody")}
    >
      {open ? <DeleteForm kind={kind} preview={preview} loading={loading} onClose={onClose} onConfirm={onConfirm} /> : null}
    </Dialog>
  );
}

function DeleteForm({
  kind,
  preview,
  loading,
  onClose,
  onConfirm,
}: Omit<Props, "open" | "onClose"> & { onClose: () => void }) {
  const { t, locale } = useLocale();
  const errorText = useShopErrorText();
  const [restock, setRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const copies = preview?.copies ?? [];
  const hasCopies = copies.length > 0;
  const copyCount = copies.reduce((sum, copy) => sum + copy.qty, 0);
  const paidUnrefunded = preview?.paidUnrefunded ?? 0;

  async function confirm() {
    setBusy(true);
    setFailure(null);
    try {
      await onConfirm(hasCopies ? restock : false);
      onClose();
    } catch (error) {
      setFailure(errorText(error));
      setBusy(false);
    }
  }

  if (loading) {
    return <p className="text-body text-muted">{t("shopReturns.deleteLoading")}</p>;
  }

  // Without the preview the copies still out are unknown, so the delete is not offered.
  if (!preview) {
    return (
      <div className="grid gap-4">
        <p role="alert" className="text-meta text-danger">
          {t("shopReturns.deleteNoPreview")}
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("shopReturns.cancel")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {hasCopies ? (
        <div className="grid gap-3 rounded-card border border-border p-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="size-5 accent-accent"
              checked={restock}
              disabled={busy}
              onChange={(event) => setRestock(event.target.checked)}
            />
            <span className="text-label font-semibold tabular-nums">
              {t("shopReturns.restockTick", { count: formatNumber(copyCount, locale) })}
            </span>
          </label>
          {restock ? (
            <div className="grid gap-1">
              <p className="text-meta text-muted">{t("shopReturns.restockList")}</p>
              <ul className="grid gap-1 text-body tabular-nums">
                {copies.map((copy) => (
                  <li key={copy.bookId}>{t("shopReturns.restockItem", { title: copy.title, qty: formatNumber(copy.qty, locale) })}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-meta text-muted">{t("shopReturns.restockOff")}</p>
          )}
        </div>
      ) : null}

      {kind === "order" && paidUnrefunded > 0 ? (
        <p role="status" className="rounded-card border border-warn/40 bg-warn/10 p-3 text-body text-text">
          {t("shopReturns.paidWarning", { amount: formatMoney(paidUnrefunded, locale) ?? "" })}
        </p>
      ) : null}

      {failure ? (
        <p role="alert" className="text-meta text-danger">
          {failure}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onClose}>
          {t("shopReturns.cancel")}
        </Button>
        <Button variant="danger" loading={busy} onClick={() => void confirm()}>
          {t(kind === "sale" ? "shopReturns.deleteSaleButton" : "shopReturns.deleteOrderButton")}
        </Button>
      </div>
    </div>
  );
}
