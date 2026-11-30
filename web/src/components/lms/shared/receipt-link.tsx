"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { lmsBlob } from "@/lib/api/lms/request";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useErrorText } from "./lms-common";

/**
 * Opens a course payment's receipt (`GET /api/v1/me/lms/payments/{id}/receipt.pdf`) in a new tab. The tab opens at once, so a phone
 * browser does not block it, and the PDF is loaded into it when it arrives.
 */
export function ReceiptLink({ paymentId, label, size = "sm" }: { paymentId: string; label?: string; size?: "sm" | "md" }) {
  const { t } = useLocale();
  const errorText = useErrorText();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function open() {
    const tab = typeof window !== "undefined" ? window.open("about:blank", "_blank") : null;
    setBusy(true);
    try {
      const blob = await lmsBlob(`/api/v1/me/lms/payments/${paymentId}/receipt.pdf`);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch (error) {
      tab?.close();
      toast({ title: errorText(error), tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="ghost" size={size} loading={busy} onClick={() => void open()}>
      {label ?? t("courses.result.receiptOpen")}
    </Button>
  );
}
