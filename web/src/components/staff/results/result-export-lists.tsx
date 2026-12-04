"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pill } from "@/components/ui/pill";
import { Table, type Column } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  downloadResultExport,
  isResultExportView,
  RESULT_EXPORT_VIEWS,
  useResultExport,
  type ResultExportRow,
  type ResultExportTag,
  type ResultExportView,
} from "@/lib/api/exam/staff-ops";
import { useFormat } from "@/lib/format/use-format";
import { useListParams } from "@/lib/url/list-params";
import { useLocale } from "@/i18n/locale-context";

/**
 * The admin's result lists: four tabs (live board, retaken, passed, failed), each with a CSV and a PDF download. The view is in
 * the URL. Shown to Master Admin and System Admin only; the API refuses everyone else.
 */
export function ResultExportLists({ examId }: { examId: string }) {
  const { t } = useLocale();
  const format = useFormat();
  const { toast } = useToast();
  const [params, setParams] = useListParams({ view: "live" });
  const view: ResultExportView = isResultExportView(params.view) ? params.view : "live";
  const board = useResultExport(examId, view);
  const [busy, setBusy] = useState<"csv" | "pdf" | null>(null);

  async function download(kind: "csv" | "pdf") {
    setBusy(kind);
    try {
      await downloadResultExport(examId, view, kind);
    } catch {
      toast({ title: t("staffOps.leaderboard.downloadFailed"), tone: "danger" });
    } finally {
      setBusy(null);
    }
  }

  const kindOf = (kind: string) =>
    ["LIVE", "ARCHIVED", "RETAKE", "PRACTICE"].includes(kind) ? t(`staffOps.leaderboard.lists.kind.${kind}`) : kind;

  const tabs = RESULT_EXPORT_VIEWS.map((value) => ({ value, label: t(`staffOps.leaderboard.lists.views.${value}`) }));

  const columns: Column<ResultExportRow>[] = [
    ...(view === "live"
      ? [
          {
            key: "rank",
            header: t("staffOps.leaderboard.lists.columns.rank"),
            cell: (row: ResultExportRow) => (row.rank == null ? "—" : format.formatNumber(row.rank)),
          },
        ]
      : []),
    { key: "name", header: t("staffOps.leaderboard.lists.columns.name"), cell: (row) => row.name || "—" },
    {
      key: "code",
      header: t("staffOps.leaderboard.lists.columns.studentCode"),
      nowrap: true,
      cell: (row) => row.studentCode || "—",
    },
    {
      key: "attempt",
      header: t("staffOps.leaderboard.lists.columns.attempt"),
      cell: (row) => kindOf(row.attemptKind),
    },
    {
      key: "score",
      header: t("staffOps.leaderboard.lists.columns.score"),
      align: "end",
      nowrap: true,
      cell: (row) =>
        row.score == null ? "—" : `${format.formatNumber(row.score)} / ${format.formatNumber(row.maximum)}`,
    },
    {
      key: "percent",
      header: t("staffOps.leaderboard.lists.columns.percent"),
      align: "end",
      cell: (row) => (row.percent == null ? "—" : `${format.formatNumber(row.percent, { decimals: 2 })}%`),
    },
    {
      key: "result",
      header: t("staffOps.leaderboard.lists.columns.result"),
      cell: (row) => <TagPill tag={row.tag} />,
    },
    ...(view === "retaken"
      ? [
          {
            key: "liveScore",
            header: t("staffOps.leaderboard.lists.columns.liveScore"),
            align: "end" as const,
            nowrap: true,
            cell: (row: ResultExportRow) =>
              row.liveScore == null ? "—" : `${format.formatNumber(row.liveScore)} / ${format.formatNumber(row.liveMaximum ?? 0)}`,
          },
          {
            key: "liveResult",
            header: t("staffOps.leaderboard.lists.columns.liveResult"),
            cell: (row: ResultExportRow) => (row.liveTag ? <TagPill tag={row.liveTag} /> : "—"),
          },
        ]
      : []),
    {
      key: "submitted",
      header: t("staffOps.leaderboard.lists.columns.submitted"),
      nowrap: true,
      cell: (row) => (row.submittedAt ? format.formatTime(new Date(row.submittedAt).getTime()) : "—"),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          tabs={tabs}
          value={view}
          onChange={(next) => setParams({ view: next })}
          ariaLabel={t("staffOps.leaderboard.lists.ariaLabel")}
          variant="pill"
          wrap
        />
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={busy === "csv"}
            disabled={busy !== null}
            onClick={() => void download("csv")}
          >
            {t("staffOps.leaderboard.lists.csv")}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={busy === "pdf"}
            disabled={busy !== null}
            onClick={() => void download("pdf")}
          >
            {t("staffOps.leaderboard.lists.pdf")}
          </Button>
        </div>
      </div>
      <p className="text-meta text-muted">{t(`staffOps.leaderboard.lists.descriptions.${view}`)}</p>

      {board.isError ? (
        <ErrorState onRetry={() => board.refetch()} error={board.error} />
      ) : (
        <Table
          columns={columns}
          rows={board.data?.rows ?? []}
          rowKey={(row) => row.participantId}
          loading={board.isPending}
          empty={<EmptyState title={t("staffOps.leaderboard.lists.empty")} />}
        />
      )}
    </div>
  );
}

function TagPill({ tag }: { tag: ResultExportTag }) {
  const { t } = useLocale();
  const tone = tag === "PASS" ? "ok" : tag === "FAIL" ? "danger" : "muted";
  return <Pill tone={tone}>{t(`staffOps.leaderboard.lists.tag.${tag}`)}</Pill>;
}
