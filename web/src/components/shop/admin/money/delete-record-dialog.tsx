"use client";

import type { DeletePreview } from "@/lib/api/shop/types";

// stub: W2 (client round); W3 uses it for online orders.
export function DeleteRecordDialog(props: {
  open: boolean;
  onClose: () => void;
  kind: "sale" | "order";
  preview: DeletePreview | undefined;
  loading: boolean;
  onConfirm: (restock: boolean) => Promise<void>;
}) {
  void props;
  return null;
}
