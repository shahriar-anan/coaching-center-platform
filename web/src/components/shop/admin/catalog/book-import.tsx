"use client";

import { useState } from "react";
import { useLocale } from "@/i18n/locale-context";
import { formatNumber } from "@/lib/format";
import { useShopErrorText } from "@/lib/api/shop/client";
import { ApiError } from "@/lib/api/errors";
import { useImportCommit, useImportPreview } from "@/lib/api/shop/admin-catalog";
import type { ImportPreview } from "@/lib/api/shop/types";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Table, type Column } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";

/** The CSV headings the import reads (contracts 6), the same as the export writes. */
const COLUMNS = [
  "id",
  "title",
  "subtitle",
  "writers",
  "category",
  "tags",
  "publisher",
  "language",
  "edition",
  "year",
  "pages",
  "isbn",
  "updated_upto",
  "list_price",
  "sale_price",
  "student_price",
  "stock",
  "own",
  "aliases",
  "description",
];

type PreviewRow = ImportPreview["rows"][number];

/**
 * Staff CSV import: choose a file, check the preview row by row, then import. A preview with any problem blocks the import.
 * The preview token lasts 30 minutes; when it has expired the server says so and the file is uploaded again.
 */
export function BookImport() {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const preview = useImportPreview();
  const commit = useImportCommit();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ImportPreview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  async function check() {
    if (!file) {
      setFailure(t("shopCatalogAdmin.importCsv.noFile"));
      return;
    }
    setFailure(null);
    setExpired(false);
    try {
      setResult(await preview.mutateAsync(file));
    } catch (error) {
      setResult(null);
      setFailure(errorText(error));
    }
  }

  async function run() {
    if (!result) return;
    setFailure(null);
    try {
      const done = await commit.mutateAsync(result.token);
      toast({ title: t("shopCatalogAdmin.importCsv.committed", { created: formatNumber(done.created, locale), updated: formatNumber(done.updated, locale) }), tone: "ok" });
      setResult(null);
      setFile(null);
    } catch (error) {
      setFailure(errorText(error));
      setExpired(error instanceof ApiError && error.message === "shopErrors.importExpired");
    }
  }

  const columns: Column<PreviewRow>[] = [
    { key: "line", header: t("shopCatalogAdmin.importCsv.colLine"), width: "w-20", align: "end", cell: (row) => <span className="tabular-nums">{formatNumber(row.line, locale)}</span> },
    {
      key: "action",
      header: t("shopCatalogAdmin.importCsv.colAction"),
      width: "w-28",
      cell: (row) => (
        <Pill tone={row.action === "CREATE" ? "accent" : "muted"}>
          {t(row.action === "CREATE" ? "shopCatalogAdmin.importCsv.actionCreate" : "shopCatalogAdmin.importCsv.actionUpdate")}
        </Pill>
      ),
    },
    { key: "title", header: t("shopCatalogAdmin.importCsv.colTitle"), cell: (row) => <span className="font-semibold">{row.title}</span> },
    {
      key: "errors",
      header: t("shopCatalogAdmin.importCsv.colErrors"),
      cell: (row) =>
        row.errors.length === 0 ? null : (
          <ul className="grid gap-1 text-meta text-danger">
            {row.errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ),
    },
  ];

  const blocked = result !== null && result.errors > 0;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("shopCatalogAdmin.importCsv.title")}
        breadcrumbs={[
          { label: t("common.staffNavGroup.bookstore"), href: "/staff/bookstore" },
          { label: t("shopCatalogAdmin.books.title"), href: "/staff/bookstore/books" },
          { label: t("shopCatalogAdmin.importCsv.title") },
        ]}
      />
      <p className="text-body text-muted">{t("shopCatalogAdmin.importCsv.lead")}</p>

      <section className="grid gap-4 rounded-card border border-border bg-card p-4 sm:p-5">
        <div className="grid gap-1">
          <p className="text-label font-semibold">{t("shopCatalogAdmin.importCsv.columnsHint")}</p>
          <p className="break-words font-mono text-meta text-muted">{COLUMNS.join(", ")}</p>
          <p className="text-meta text-muted">{t("shopCatalogAdmin.importCsv.idHint")}</p>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-control border border-border-control bg-card px-4 text-label font-medium hover:bg-bg">
            <span>{t("shopCatalogAdmin.importCsv.chooseFile")}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setResult(null);
                setFailure(null);
              }}
            />
          </label>
          {file ? <span className="text-meta text-muted">{t("shopCatalogAdmin.importCsv.chosen", { name: file.name })}</span> : null}
          <Button loading={preview.isPending} disabled={!file} onClick={() => void check()}>
            {t("shopCatalogAdmin.importCsv.preview")}
          </Button>
        </div>
        {failure && !result ? (
          <p role="alert" className="text-meta text-danger">
            {failure}
          </p>
        ) : null}
      </section>

      {preview.isError && !result ? <ErrorState error={preview.error} onRetry={() => void check()} /> : null}

      {result ? (
        <section className="grid gap-4">
          <h2 className="text-card-title font-extrabold text-text">{t("shopCatalogAdmin.importCsv.previewTitle")}</h2>
          <p className="text-label font-semibold tabular-nums">
            {t("shopCatalogAdmin.importCsv.summary", {
              creates: formatNumber(result.creates, locale),
              updates: formatNumber(result.updates, locale),
              errors: formatNumber(result.errors, locale),
            })}
          </p>
          <Table
            columns={columns}
            rows={result.rows}
            rowKey={(row) => String(row.line)}
            empty={<p className="text-body text-muted">{t("shopCatalogAdmin.importCsv.empty")}</p>}
          />
          {blocked ? (
            <p role="alert" className="text-meta text-danger">
              {t("shopCatalogAdmin.importCsv.commitBlocked")}
            </p>
          ) : null}
          {failure ? (
            <p role="alert" className="text-meta text-danger">
              {failure}
            </p>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            {expired ? (
              <Button variant="secondary" onClick={() => void check()}>
                {t("shopCatalogAdmin.importCsv.uploadAgain")}
              </Button>
            ) : null}
            <Button disabled={blocked} loading={commit.isPending} onClick={() => void run()}>
              {t("shopCatalogAdmin.importCsv.commit")}
            </Button>
          </div>
        </section>
      ) : null}

      <Button variant="ghost" href="/staff/bookstore/books">
        {t("shopCatalogAdmin.importCsv.backToBooks")}
      </Button>
    </div>
  );
}
