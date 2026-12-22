"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { Pill } from "@/components/ui/pill";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { Select } from "@/components/ui/select";
import { Table, type Column } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useListParams } from "@/lib/url/list-params";
import { useFormat } from "@/lib/format/use-format";
import { useRole } from "@/lib/auth/guards";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  queryString,
  useBulkOrders,
  useCouriers,
  useStaffOrders,
  type BulkOrderResult,
  type OrderTab,
  type StaffOrderFilters,
} from "@/lib/api/shop/admin-orders";
import type { OrderStatus, StaffOrderRow } from "@/lib/api/shop/types";
import { downloadStaffFile, openSlipSheet, openStaffPdf } from "./staff-files";
import { shopCaps, statusTone } from "./shop-caps";

const PAGE_SIZE = 50;
/** "ALL" shows every order; the default tab is the orders that need a step. */
const ALL = "ALL";
const STATUSES: OrderStatus[] = [
  "AWAITING_PAYMENT",
  "PLACED",
  "CONFIRMED",
  "PACKED",
  "SHIPPED",
  "DELIVERED",
  "READY_FOR_PICKUP",
  "COLLECTED",
  "CANCELLED",
  "RETURNED",
  "EXPIRED",
];

const DEFAULTS = {
  status: "NEEDS_ACTION" as string,
  payment: "",
  delivery: "",
  courier: "",
  from: "",
  to: "",
  q: "",
  page: 0,
};

/**
 * The orders, filtered and paged in the address. A phone gets the card view that `Table` draws. Bulk packing and shipping, and the
 * invoice and slip prints, work on the ticked rows; the API says which ones it refused and why.
 */
export function StaffOrdersList() {
  const { t } = useLocale();
  const { formatDateTime, formatMoney } = useFormat();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const { role } = useRole();
  const caps = shopCaps(role);
  const [params, setParams] = useListParams(DEFAULTS);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [refusedResult, setRefusedResult] = useState<BulkOrderResult | null>(null);
  const [courierId, setCourierId] = useState("");
  const [shipOpen, setShipOpen] = useState(false);

  const filters: StaffOrderFilters = {
    status: params.status === ALL ? undefined : params.status,
    payment: params.payment,
    delivery: params.delivery,
    courier: params.courier,
    from: params.from,
    to: params.to,
    q: params.q,
    page: params.page,
  };
  const orders = useStaffOrders(filters);
  const couriers = useCouriers();
  const bulk = useBulkOrders();

  /** Changing a filter or a page clears the selection: the ticked rows may no longer be on screen. */
  function update(next: Parameters<typeof setParams>[0]) {
    setSelected(new Set());
    setRefusedResult(null);
    setParams(next);
  }

  const counts = orders.data?.counts ?? {};
  const allCount = STATUSES.reduce((sum, status) => sum + (counts[status] ?? 0), 0);
  const tabs = [
    { value: "NEEDS_ACTION", label: t("shopAdmin.status.NEEDS_ACTION"), badge: counts.NEEDS_ACTION ?? 0 },
    { value: ALL, label: t("shopAdmin.common.all"), badge: allCount },
    ...STATUSES.filter((status) => (counts[status] ?? 0) > 0 || params.status === status).map((status) => ({
      value: status,
      label: t(`shopAdmin.status.${status}`),
      badge: counts[status] ?? 0,
    })),
  ];

  const rows = orders.data?.items ?? [];
  const total = orders.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const anyFilter = Boolean(params.payment || params.delivery || params.courier || params.from || params.to || params.q);
  const allOnPage = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const selectedIds = [...selected];

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allOnPage ? new Set() : new Set(rows.map((row) => row.id)));
  }

  function exportQuery() {
    return queryString({
      status: params.status === ALL ? undefined : params.status,
      payment: params.payment,
      delivery: params.delivery,
      courier: params.courier,
      from: params.from,
      to: params.to,
      q: params.q,
    });
  }

  async function exportCsv() {
    try {
      await downloadStaffFile(`/api/v1/staff/shop/orders.csv${exportQuery()}`, "orders.csv");
      toast({ title: t("shopAdmin.orders.exported"), tone: "ok" });
    } catch {
      toast({ title: t("shopAdmin.common.fileFailed"), tone: "danger" });
    }
  }

  async function printInvoices() {
    if (selectedIds.length === 0) {
      toast({ title: t("shopAdmin.orders.bulk.needOne"), tone: "danger" });
      return;
    }
    try {
      await openStaffPdf(`/api/v1/staff/shop/orders/print.pdf?ids=${selectedIds.join(",")}&kind=INVOICE`);
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  /** The courier slips open on the print page, one slip per A4 page; the page itself shows any refusal. */
  function printSlips() {
    if (selectedIds.length === 0) {
      toast({ title: t("shopAdmin.orders.bulk.needOne"), tone: "danger" });
      return;
    }
    openSlipSheet(selectedIds);
  }

  async function runBulk(action: "PACK" | "SHIP") {
    if (selectedIds.length === 0) {
      toast({ title: t("shopAdmin.orders.bulk.needOne"), tone: "danger" });
      return;
    }
    try {
      const result = await bulk.mutateAsync({
        ids: selectedIds,
        action,
        courierId: action === "SHIP" ? courierId : undefined,
      });
      setRefusedResult(result);
      setSelected(new Set(result.refused.map((row) => row.id)));
      toast({ title: t("shopAdmin.orders.bulk.done", { changed: result.changed }), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const columns: Column<StaffOrderRow>[] = [
    {
      key: "select",
      header: (
        <input
          type="checkbox"
          aria-label={t("shopAdmin.orders.selectAll")}
          checked={allOnPage}
          onChange={toggleAll}
          className="size-5 accent-accent"
        />
      ),
      width: "w-12",
      cell: (row) => (
        <input
          type="checkbox"
          aria-label={t("shopAdmin.orders.select", { orderNo: row.orderNo })}
          checked={selected.has(row.id)}
          onChange={() => toggle(row.id)}
          className="size-5 accent-accent"
        />
      ),
    },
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
      mobileHidden: true,
      cell: (row) => formatDateTime(row.createdAt, { year: "auto" }),
    },
    {
      key: "buyer",
      header: t("shopAdmin.orders.columns.buyer"),
      cell: (row) => (
        <span className="grid">
          <span>{row.buyerName}</span>
          <span className="text-meta text-muted tabular-nums">{row.phone}</span>
        </span>
      ),
    },
    {
      key: "total",
      header: t("shopAdmin.orders.columns.total"),
      align: "end",
      nowrap: true,
      cell: (row) => formatMoney(row.total) ?? "",
    },
    {
      key: "due",
      header: t("shopAdmin.orders.columns.due"),
      align: "end",
      nowrap: true,
      mobileHidden: true,
      cell: (row) => formatMoney(row.due) ?? "",
    },
    {
      key: "payment",
      header: t("shopAdmin.orders.columns.payment"),
      mobileHidden: true,
      cell: (row) => t(`shopAdmin.payment.${row.paymentKind}`),
    },
    {
      key: "delivery",
      header: t("shopAdmin.orders.columns.delivery"),
      mobileHidden: true,
      cell: (row) => t(`shopAdmin.delivery.${row.deliveryKind}`),
    },
    {
      key: "status",
      header: t("shopAdmin.orders.columns.status"),
      cell: (row) => <Pill tone={statusTone(row.status)}>{t(`shopAdmin.status.${row.status}`)}</Pill>,
    },
    {
      key: "flags",
      header: t("shopAdmin.orders.columns.flags"),
      cell: (row) => (
        <span className="flex flex-wrap gap-1.5">
          {row.risky ? <Pill tone="danger">{t("shopAdmin.orders.flags.risky")}</Pill> : null}
          <Pill tone={row.phoneConfirmed ? "ok" : "muted"}>
            {row.phoneConfirmed ? t("shopAdmin.orders.flags.phoneConfirmed") : t("shopAdmin.orders.flags.phoneNotConfirmed")}
          </Pill>
        </span>
      ),
    },
  ];

  return (
    <div className="grid gap-4">
      <PageHeader
        title={t("shopAdmin.orders.title")}
        actions={
          <Button variant="secondary" size="sm" onClick={() => void exportCsv()}>
            {t("shopAdmin.common.csvDownload")}
          </Button>
        }
      />

      <Tabs
        ariaLabel={t("shopAdmin.orders.title")}
        variant="pill"
        value={params.status}
        onChange={(value) => update({ status: value as OrderTab })}
        tabs={tabs}
      />

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(5,minmax(0,1fr))]">
        <SearchInput
          id="orders-search"
          value={params.q}
          placeholder={t("shopAdmin.orders.searchPlaceholder")}
          onChange={(value) => update({ q: value })}
        />
        <Field label={t("shopAdmin.orders.filters.payment")}>
          <Select value={params.payment} onChange={(event) => update({ payment: event.target.value })}>
            <option value="">{t("shopAdmin.common.any")}</option>
            {(["ONLINE", "COD", "PICKUP"] as const).map((value) => (
              <option key={value} value={value}>
                {t(`shopAdmin.payment.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopAdmin.orders.filters.delivery")}>
          <Select value={params.delivery} onChange={(event) => update({ delivery: event.target.value })}>
            <option value="">{t("shopAdmin.common.any")}</option>
            {(["INSIDE", "OUTSIDE", "PICKUP"] as const).map((value) => (
              <option key={value} value={value}>
                {t(`shopAdmin.delivery.${value}`)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopAdmin.orders.filters.courier")}>
          <Select value={params.courier} onChange={(event) => update({ courier: event.target.value })}>
            <option value="">{t("shopAdmin.orders.filters.anyCourier")}</option>
            {(couriers.data ?? []).map((courier) => (
              <option key={courier.id} value={courier.id}>
                {courier.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("shopAdmin.orders.filters.from")}>
          <TextInput type="date" value={params.from} onChange={(event) => update({ from: event.target.value })} />
        </Field>
        <Field label={t("shopAdmin.orders.filters.to")}>
          <TextInput type="date" value={params.to} onChange={(event) => update({ to: event.target.value })} />
        </Field>
      </div>
      {anyFilter ? (
        <div>
          <Button variant="ghost" size="sm" onClick={() => update({ payment: "", delivery: "", courier: "", from: "", to: "", q: "" })}>
            {t("shopAdmin.common.clearFilters")}
          </Button>
        </div>
      ) : null}

      {caps.orders && selected.size > 0 ? (
        <section aria-label={t("shopAdmin.orders.selected", { count: selected.size })} className="grid gap-3 rounded-card border border-border bg-card p-4 shadow-[var(--card-shadow)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium">{t("shopAdmin.orders.selected", { count: selected.size })}</p>
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              {t("shopAdmin.orders.clearSelection")}
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Button variant="secondary" size="sm" loading={bulk.isPending} onClick={() => void runBulk("PACK")}>
              {t("shopAdmin.orders.bulk.pack")}
            </Button>
            <div className="grid min-w-48 gap-1">
              <Field label={t("shopAdmin.orders.bulk.courier")}>
                <Select value={courierId} onChange={(event) => setCourierId(event.target.value)}>
                  <option value="">{t("shopAdmin.orders.bulk.courierPick")}</option>
                  {(couriers.data ?? [])
                    .filter((courier) => courier.active)
                    .map((courier) => (
                      <option key={courier.id} value={courier.id}>
                        {courier.name}
                      </option>
                    ))}
                </Select>
              </Field>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={!courierId}
              loading={bulk.isPending}
              onClick={() => setShipOpen(true)}
            >
              {t("shopAdmin.orders.bulk.ship")}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void printInvoices()}>
              {t("shopAdmin.orders.bulk.invoices")}
            </Button>
            <Button variant="secondary" size="sm" onClick={printSlips}>
              {t("shopAdmin.orders.bulk.slips")}
            </Button>
          </div>
          <p className="text-meta text-muted">{t("shopAdmin.orders.bulk.shipHint")}</p>
        </section>
      ) : null}

      {refusedResult && refusedResult.refused.length > 0 ? (
        <section role="alert" className="grid gap-1 rounded-card border border-warn/40 bg-warn/10 p-4 text-body">
          <p className="font-medium">{t("shopAdmin.orders.bulk.refused", { count: refusedResult.refused.length })}</p>
          <ul className="grid gap-1">
            {refusedResult.refused.map((row) => {
              const order = rows.find((candidate) => candidate.id === row.id);
              return (
                <li key={row.id} className="text-meta">
                  {t("shopAdmin.orders.bulk.refusedRow", {
                    orderNo: order?.orderNo ?? row.id,
                    reason: t(`shopErrors.${row.key}`),
                  })}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {orders.isError ? (
        <ErrorState onRetry={() => void orders.refetch()} message={t("shopAdmin.orders.loadFailed")} error={orders.error} />
      ) : null}
      {orders.isError && !orders.data ? null : (
        <>
          <Table
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            loading={orders.isPending}
            empty={
              <p className="rounded-card border border-dashed border-border bg-card p-6 text-center text-muted">
                {t("shopAdmin.orders.empty")}
              </p>
            }
          />
          <p className="text-meta tabular-nums text-muted">{t("shopAdmin.orders.count", { count: total })}</p>
          <Pagination page={params.page} totalPages={totalPages} onPage={(page) => update({ page })} />
        </>
      )}

      <ConfirmDialog
        open={shipOpen}
        onOpenChange={setShipOpen}
        title={t("shopAdmin.action.SHIP.title")}
        body={t("shopAdmin.orders.bulk.confirmShip", { count: selected.size })}
        confirmLabel={t("shopAdmin.action.SHIP.confirm")}
        onConfirm={() => runBulk("SHIP")}
      />
    </div>
  );
}
