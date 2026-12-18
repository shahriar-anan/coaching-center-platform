"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Stat, StatRow } from "@/components/ui/stat";
import { Table, type Column } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useRole } from "@/lib/auth/guards";
import { useFormat } from "@/lib/format/use-format";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useCodBlocks,
  useCreateCodBlock,
  useDeleteCodBlock,
  useStaffCustomer,
} from "@/lib/api/shop/admin-orders";
import type { StaffOrderRow } from "@/lib/api/shop/types";
import { Panel } from "./panel";
import { shopCaps, statusTone } from "./shop-caps";

/** One buyer for staff: their totals, recent orders, and the cash-on-delivery block (Master Admin only). */
export function ShopCustomerDetail({ userId }: { userId: string }) {
  const { t } = useLocale();
  const { formatDateTime, formatMoney } = useFormat();
  const { role } = useRole();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const caps = shopCaps(role);
  const customer = useStaffCustomer(userId);
  const blocks = useCodBlocks();
  const createBlock = useCreateCodBlock();
  const deleteBlock = useDeleteCodBlock();
  const [blockOpen, setBlockOpen] = useState(false);
  const [unblockOpen, setUnblockOpen] = useState(false);
  const [reason, setReason] = useState("");

  if (customer.isPending) {
    return <Skeleton variant="card" count={2} />;
  }
  if (customer.isError && !customer.data) {
    return <ErrorState onRetry={() => void customer.refetch()} message={t("shopAdmin.customer.error")} error={customer.error} />;
  }
  const data = customer.data;
  if (!data) {
    return null;
  }

  // The live block on this account, if any (the list is the API's; the buyer's flag is what the page leans on).
  const block = (blocks.data ?? []).find((row) => row.userId === userId);

  const recentColumns: Column<StaffOrderRow>[] = [
    {
      key: "order",
      header: t("shopAdmin.orders.columns.order"),
      nowrap: true,
      cell: (row) => (
        <Link href={`/staff/bookstore/orders/${row.id}`} className="font-medium tabular-nums text-text-accent hover:underline">
          {row.orderNo}
        </Link>
      ),
    },
    {
      key: "date",
      header: t("shopAdmin.orders.columns.date"),
      nowrap: true,
      cell: (row) => formatDateTime(row.createdAt, { year: "auto" }),
    },
    {
      key: "total",
      header: t("shopAdmin.orders.columns.total"),
      align: "end",
      nowrap: true,
      cell: (row) => formatMoney(row.total) ?? "",
    },
    {
      key: "status",
      header: t("shopAdmin.orders.columns.status"),
      cell: (row) => <Pill tone={statusTone(row.status)}>{t(`shopAdmin.status.${row.status}`)}</Pill>,
    },
  ];

  async function confirmBlock() {
    try {
      await createBlock.mutateAsync({ userId, reason: reason.trim() });
      setReason("");
      toast({ title: t("shopAdmin.customer.cod.blocked"), tone: "ok" });
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  async function confirmUnblock() {
    if (!block) return;
    try {
      await deleteBlock.mutateAsync(block.id);
      toast({ title: t("shopAdmin.customer.cod.open"), tone: "ok" });
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        breadcrumbs={[
          { label: t("shopAdmin.customer.back"), href: "/staff/bookstore/customers" },
          { label: data.name },
        ]}
        title={data.name}
      />

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-meta text-muted">
        <span className="tabular-nums">
          {t("shopAdmin.customer.phone")}: {data.phone ?? t("shopAdmin.customer.noPhone")}
        </span>
        {data.email ? <span>{t("shopAdmin.customer.email")}: {data.email}</span> : null}
      </div>

      <StatRow className="flex-wrap sm:flex-nowrap">
        <Stat value={data.orders} label={t("shopAdmin.customer.stats.orders")} />
        <Stat value={formatMoney(data.spent) ?? ""} label={t("shopAdmin.customer.stats.spent")} />
        <Stat value={data.delivered} label={t("shopAdmin.customer.stats.delivered")} />
        <Stat value={data.returned} label={t("shopAdmin.customer.stats.returned")} />
      </StatRow>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,22rem)]">
        <Panel title={t("shopAdmin.customer.recent")}>
          {data.recent.length === 0 ? (
            <p className="text-meta text-muted">{t("shopAdmin.customer.noOrders")}</p>
          ) : (
            <Table<StaffOrderRow> columns={recentColumns} rows={data.recent} rowKey={(row) => row.id} />
          )}
        </Panel>

        <Panel title={t("shopAdmin.customer.cod.title")}>
          {data.codBlocked ? (
            <div className="grid gap-2">
              <Pill tone="danger">{t("shopAdmin.customer.cod.blocked")}</Pill>
              {block ? (
                <p className="text-meta text-muted">
                  {t("shopAdmin.customer.cod.by", { reason: block.reason, name: block.byName })}
                </p>
              ) : null}
              <p className="text-meta text-muted">{t("shopAdmin.customer.cod.blockedNote")}</p>
              {caps.delete && block ? (
                <Button variant="secondary" size="sm" onClick={() => setUnblockOpen(true)}>
                  {t("shopAdmin.customer.cod.unblock")}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-2">
              <p className="text-meta text-muted">{t("shopAdmin.customer.cod.open")}</p>
              {caps.money ? (
                <Button variant="secondary" size="sm" onClick={() => setBlockOpen(true)}>
                  {t("shopAdmin.customer.cod.block")}
                </Button>
              ) : null}
            </div>
          )}
          {!caps.money ? <p className="text-meta text-muted">{t("shopAdmin.common.moneyNote")}</p> : null}
        </Panel>
      </div>

      <ConfirmDialog
        open={blockOpen}
        onOpenChange={(open) => {
          setBlockOpen(open);
          if (!open) setReason("");
        }}
        title={t("shopAdmin.customer.cod.blockTitle", { name: data.name })}
        body={t("shopAdmin.customer.cod.blockBody")}
        confirmLabel={t("shopAdmin.customer.cod.confirmBlock")}
        tone="danger"
        confirmDisabled={reason.trim().length === 0}
        onConfirm={confirmBlock}
      >
        <Field label={t("shopAdmin.customer.cod.reason")} hint={t("shopAdmin.customer.cod.reasonHint")} required>
          <Textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </ConfirmDialog>

      <ConfirmDialog
        open={unblockOpen}
        onOpenChange={setUnblockOpen}
        title={t("shopAdmin.customer.cod.unblockTitle", { name: data.name })}
        body={t("shopAdmin.customer.cod.unblockBody")}
        confirmLabel={t("shopAdmin.customer.cod.confirmUnblock")}
        onConfirm={confirmUnblock}
      />
    </div>
  );
}
