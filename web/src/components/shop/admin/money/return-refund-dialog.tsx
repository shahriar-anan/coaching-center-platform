"use client";

import type { RefundMethod, ReturnInput, ReturnReason } from "@/lib/api/shop/types";

export type ReturnableLine = {
  key: string;
  lineId?: string;
  bookId?: string | null;
  setId?: string | null;
  title: string;
  sold: number;
  returned: number;
  unitPaid: number;
};

export type { RefundMethod, ReturnInput, ReturnReason };

// stub: W2 (client round); W3 uses it for online orders.
export function ReturnRefundDialog(props: {
  open: boolean;
  onClose: () => void;
  title: string;
  lines: ReturnableLine[];
  paid: number;
  refunded: number;
  allowRestock: boolean;
  onSubmit: (input: ReturnInput) => Promise<void>;
}) {
  void props;
  return null;
}
