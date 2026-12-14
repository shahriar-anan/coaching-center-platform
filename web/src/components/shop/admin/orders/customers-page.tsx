"use client";

import Link from "next/link";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Pill } from "@/components/ui/pill";
import { SearchInput } from "@/components/ui/search-input";
import { Table, type Column } from "@/components/ui/table";
import { useLocale } from "@/i18n/locale-context";
import { useFormat } from "@/lib/format/use-format";
import { useListParams } from "@/lib/url/list-params";
import { useStaffCustomers } from "@/lib/api/shop/admin-orders";
import type { CustomerRow } from "@/lib/api/shop/types";

const PAGE_SIZE = 50;
const DEFAULTS = { q: "", page: 0 };

/** The buyers who have ordered: their orders, spend, deliveries and returns, and whether cash on delivery is blocked for them. */
export function ShopCustomers() {
  const { t } = useLocale();
  const { formatDateTime, formatMoney } = useFormat();
  const [params, setParams] = useListParams(DEFAULTS);
  const customers = useStaffCustomers({ q: params.q, page: params.page });

  const rows = customers.data?.items ?? [];
  const total = customers.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const columns: Column<CustomerRow>[] = [
    {
      key: "name",
      header: t("shopAdmin.customers.columns.name"),
      cell: (row) => (
        <Link href={`/staff/bookstore/customers/${row.userId}`} className="font-medium text-text-accent hover:underline">
          {row.name}
        </Link>
      ),
    },
    {
      key: "phone",
      header: t("shopAdmin.customers.columns.phone"),
      nowrap: true,
      cell: (row) => <span className="tabular-nums">{row.phone ?? ""}</span>,
    },
    {
      key: "orders",
      header: t("shopAdmin.customers.columns.orders"),
      align: "end",
      cell: (row) => <span className="tabular-nums">{row.orders}</span>,
    },
    {
      key: "spent",
      header: t("shopAdmin.customers.columns.spent"),
      align: "end",
      nowrap: true,
      cell: (row) => formatMoney(row.spent) ?? "",
    },
    {
      key: "delivered",
      header: t("shopAdmin.customers.columns.delivered"),
      align: "end",
      mobileHidden: true,
      cell: (row) => <span className="tabular-nums">{row.delivered}</span>,
    },
    {
      key: "returned",
      header: t("shopAdmin.customers.columns.returned"),
      align: "end",
      mobileHidden: true,
      cell: (row) => <span className="tabular-nums">{row.returned}</span>,
    },
    {
      key: "last",
      header: t("shopAdmin.customers.columns.last"),
      nowrap: true,
      mobileHidden: true,
      cell: (row) => (row.lastOrderAt ? formatDateTime(row.lastOrderAt, { year: "auto" }) : ""),
    },
    {
      key: "cod",
      header: t("shopAdmin.customers.columns.cod"),
      cell: (row) => (row.codBlocked ? <Pill tone="danger">{t("shopAdmin.customers.blocked")}</Pill> : null),
    },
  ];

  return (
    <div className="grid gap-4">
      <PageHeader title={t("shopAdmin.customers.title")} />
      <div className="max-w-md">
        <SearchInput
          id="customers-search"
          value={params.q}
          placeholder={t("shopAdmin.customers.searchPlaceholder")}
          onChange={(value) => setParams({ q: value })}
        />
      </div>

      {customers.isError && !customers.data ? (
        <ErrorState onRetry={() => void customers.refetch()} message={t("shopAdmin.customers.loadFailed")} error={customers.error} />
      ) : (
        <>
          {customers.isError ? (
            <ErrorState onRetry={() => void customers.refetch()} message={t("shopAdmin.customers.loadFailed")} error={customers.error} />
          ) : null}
          <Table
            columns={columns}
            rows={rows}
            rowKey={(row) => row.userId}
            loading={customers.isPending}
            empty={
              <p className="rounded-card border border-dashed border-border bg-card p-6 text-center text-muted">
                {t("shopAdmin.customers.empty")}
              </p>
            }
          />
          <p className="text-meta tabular-nums text-muted">{t("shopAdmin.customers.count", { count: total })}</p>
          <Pagination page={params.page} totalPages={totalPages} onPage={(page) => setParams({ page })} />
        </>
      )}
    </div>
  );
}
