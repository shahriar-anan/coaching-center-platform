"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useRole } from "@/lib/auth/guards";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { useMaterialOrder, useStaffMaterials, useStaffMaterialTopics, type MaterialStatus, type StaffMaterial } from "@/lib/api/content/materials";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { Pill, type PillTone } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Table, type Column } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { TopicsDialog } from "@/components/content/materials/topics-dialog";

const STATUS_TONE: Record<MaterialStatus, PillTone> = { DRAFT: "muted", PUBLISHED: "ok", HIDDEN: "warn" };

/** The materials in the staff area. Master Admin orders them with the arrows (shown when no filter is on). */
export function MaterialsStaffList() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const errorText = useErrorText();
  const role = useRole();
  const [topic, setTopic] = useState("");
  const [status, setStatus] = useState("");
  const [topicsOpen, setTopicsOpen] = useState(false);
  const topics = useStaffMaterialTopics();
  const list = useStaffMaterials(topic, status);
  const order = useMaterialOrder();
  const filtered = topic !== "" || status !== "";
  const rows = list.data ?? [];
  const canOrder = role.isMasterAdmin && !filtered;

  const topicName = (id: string | null) => {
    const found = (topics.data ?? []).find((item) => item.id === id);
    return found ? (locale === "bn" ? found.titleBn : found.titleEn) : t("materials.staff.noTopic");
  };

  const statusLabel = (value: MaterialStatus) =>
    value === "PUBLISHED" ? t("materials.staff.statusPublished") : value === "HIDDEN" ? t("materials.staff.statusHidden") : t("materials.staff.statusDraft");

  async function move(index: number, by: number) {
    const ids = rows.map((row) => row.id);
    const target = index + by;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await order.mutateAsync(ids);
      toast({ title: t("materials.staff.orderSaved"), tone: "ok" });
    } catch (failure) {
      toast({ title: errorText(failure), tone: "danger" });
    }
  }

  const columns: Column<StaffMaterial>[] = [
    {
      key: "title",
      header: t("materials.staff.colTitle"),
      cell: (item) => (
        <span className="grid min-w-0">
          <span className="truncate font-semibold">{locale === "bn" ? item.titleBn : item.titleEn}</span>
          <span className="truncate text-meta text-muted">{locale === "bn" ? item.titleEn : item.titleBn}</span>
        </span>
      ),
    },
    { key: "topic", header: t("materials.staff.colTopic"), width: "w-44", cell: (item) => topicName(item.topicId) },
    {
      key: "status",
      header: t("materials.staff.colStatus"),
      width: "w-36",
      cell: (item) => <Pill tone={STATUS_TONE[item.status]}>{statusLabel(item.status)}</Pill>,
    },
    {
      key: "file",
      header: t("materials.staff.colFile"),
      width: "w-32",
      cell: (item) => (item.hasFile ? t("materials.pdf") : t("materials.staff.noFile")),
    },
    {
      key: "order",
      header: "",
      width: "w-24",
      align: "end",
      cell: (item) =>
        canOrder ? (
          <span className="flex justify-end" onClick={(event) => event.stopPropagation()}>
            <IconButton
              label={t("materials.staff.moveUp")}
              icon={<ArrowUp className="size-4" />}
              disabled={rows[0]?.id === item.id || order.isPending}
              onClick={() => void move(rows.findIndex((row) => row.id === item.id), -1)}
            />
            <IconButton
              label={t("materials.staff.moveDown")}
              icon={<ArrowDown className="size-4" />}
              disabled={rows[rows.length - 1]?.id === item.id || order.isPending}
              onClick={() => void move(rows.findIndex((row) => row.id === item.id), 1)}
            />
          </span>
        ) : null,
    },
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t("materials.staff.title")}
        breadcrumbs={[{ label: t("common.nav.dashboard"), href: "/staff" }, { label: t("materials.staff.title") }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setTopicsOpen(true)}>
              {t("materials.staff.manageTopics")}
            </Button>
            <Button href="/staff/materials/new">{t("materials.staff.newMaterial")}</Button>
          </div>
        }
      />
      <p className="text-body text-muted">{t("materials.staff.lead")}</p>
      {!role.isMasterAdmin ? <p className="rounded-xl border border-border bg-card p-4 text-meta text-muted">{t("materials.staff.masterOnly")}</p> : null}

      <div className="flex flex-col gap-3 md:flex-row">
        <Select aria-label={t("materials.topicLabel")} value={topic} onChange={(event) => setTopic(event.target.value)} className="md:w-64">
          <option value="">{t("materials.allTopics")}</option>
          {(topics.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {locale === "bn" ? item.titleBn : item.titleEn}
            </option>
          ))}
        </Select>
        <Select aria-label={t("materials.staff.colStatus")} value={status} onChange={(event) => setStatus(event.target.value)} className="md:w-56">
          <option value="">{t("materials.staff.allStatuses")}</option>
          <option value="DRAFT">{t("materials.staff.statusDraft")}</option>
          <option value="PUBLISHED">{t("materials.staff.statusPublished")}</option>
          <option value="HIDDEN">{t("materials.staff.statusHidden")}</option>
        </Select>
      </div>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <Table
          columns={columns}
          rows={rows}
          rowKey={(item) => item.id}
          onRowClick={(item) => router.push(`/staff/materials/${item.id}`)}
          loading={list.isPending}
          empty={filtered ? t("materials.staff.emptyFiltered") : t("materials.staff.empty")}
        />
      )}
      <TopicsDialog open={topicsOpen} onOpenChange={setTopicsOpen} />
    </div>
  );
}
