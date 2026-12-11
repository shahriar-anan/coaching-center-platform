"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { formatMoney, pickTitle } from "@/lib/format";
import { dhakaToday } from "@/lib/api/lms/money";
import { useBatches, useGrantCourse, useStaffCourses, useStudentSearch } from "@/lib/api/lms/staff";
import type { LmsGrantRequest } from "@/lib/api/lms/types";
import { useErrorText, useLmsRole } from "@/components/lms/shared/lms-common";
import { Button } from "@/components/ui/button";
import { DateTimeInput } from "@/components/ui/date-time-input";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";

type Money = "FREE" | "FULL" | "CUSTOM";

/** `/staff/courses/grant`: the Master Admin gives a course to one student or to a whole offline batch, free, at a price, or in parts (plan section 7). */
export function GrantPage() {
  const { t, locale } = useLocale();
  const role = useLmsRole();
  const params = useSearchParams();
  const courses = useStaffCourses();
  const batches = useBatches(role === "MASTER_ADMIN");
  const grant = useGrantCourse();
  const errorText = useErrorText();
  const { toast } = useToast();

  const [courseId, setCourseId] = useState(params.get("course") ?? "");
  const [target, setTarget] = useState<"STUDENT" | "BATCH">("STUDENT");
  const [studentQuery, setStudentQuery] = useState("");
  const students = useStudentSearch(studentQuery);
  const [studentId, setStudentId] = useState<string | null>(null);
  const [studentLabel, setStudentLabel] = useState("");
  const [batchId, setBatchId] = useState("");
  const [money, setMoney] = useState<Money>("FREE");
  const [total, setTotal] = useState<number>(0);
  const [parts, setParts] = useState<{ amount: number; dueOn: string }[]>([
    { amount: 0, dueOn: dhakaToday() },
  ]);

  const published = useMemo(() => (courses.data ?? []).filter((c) => c.status === "PUBLISHED"), [courses.data]);
  if (role !== "MASTER_ADMIN") return <EmptyState title={t("courses.staff.grantMasterOnly")} body={t("courses.staff.grantMasterOnlyBody")} />;
  if (courses.isPending || batches.isPending) return <Skeleton variant="card" count={3} />;

  const targetOk = target === "STUDENT" ? studentId !== null : batchId !== "";
  const moneyOk = money === "FREE" || (money === "FULL" ? total > 0 : parts.every((p) => p.amount > 0 && p.dueOn) && parts.length > 0);
  const valid = courseId !== "" && targetOk && moneyOk;

  function submit() {
    const request: LmsGrantRequest = {
      courseId,
      target: target === "STUDENT" ? { kind: "STUDENT", studentId: studentId! } : { kind: "BATCH", batchId },
      money:
        money === "FREE"
          ? { kind: "FREE" }
          : money === "FULL"
            ? { kind: "PRICE", total, parts: null }
            : { kind: "PRICE", total: parts.reduce((s, p) => s + p.amount, 0), parts },
    };
    grant.mutate(request, {
      onSuccess: (result) => {
        toast({ title: t("courses.staff.granted", { created: String(result.created), skipped: String(result.skipped) }), tone: "ok" });
        setStudentId(null);
        setStudentLabel("");
        setStudentQuery("");
      },
      onError: (error) => toast({ title: errorText(error), tone: "danger" }),
    });
  }

  return (
    <>
      <PageHeader
        title={t("courses.staff.grantTitle")}
        breadcrumbs={[{ label: t("courses.staff.home"), href: "/staff" }, { label: t("courses.staff.listTitle"), href: "/staff/courses" }, { label: t("courses.staff.grantTitle") }]}
      />
      <form
        className="grid max-w-3xl gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) submit();
        }}
      >
        <section className="grid gap-4 rounded-card border border-border bg-card p-4">
          <Field label={t("courses.staff.grantCourse")} required>
            <Select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              <option value="">{t("courses.staff.pickCourse")}</option>
              {published.map((c) => (
                <option key={c.id} value={c.id}>{pickTitle(c, locale)}</option>
              ))}
            </Select>
          </Field>
          <Field label={t("courses.staff.grantTo")}>
            <Select value={target} onChange={(e) => setTarget(e.target.value as typeof target)}>
              <option value="STUDENT">{t("courses.staff.oneStudent")}</option>
              <option value="BATCH">{t("courses.staff.wholeBatch")}</option>
            </Select>
          </Field>
          {target === "STUDENT" ? (
            <div className="grid gap-2">
              <Field label={t("courses.staff.findStudent")} hint={t("courses.staff.findStudentHint")}>
                <TextInput type="search" value={studentQuery} onChange={(e) => setStudentQuery(e.target.value)} />
              </Field>
              {studentId ? (
                <p className="text-body">
                  {t("courses.staff.chosen", { name: studentLabel })}{" "}
                  <Button variant="ghost" size="sm" onClick={() => setStudentId(null)}>{t("courses.staff.change")}</Button>
                </p>
              ) : (
                <ul className="grid gap-1">
                  {(students.data ?? []).map((s) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setStudentId(s.id);
                          setStudentLabel(`${s.name} (${s.phone})`);
                        }}
                        className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-control border border-border px-3 text-start text-body fx-transition hover:bg-bg", fx.tint, fx.rowBar)}
                      >
                        <span className="font-semibold">{s.name}</span>
                        <span className="text-meta text-muted">{s.phone}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <Field label={t("courses.staff.batch")}>
              <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">{t("courses.staff.pickBatch")}</option>
                {(batches.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>{pickTitle({ titleEn: b.nameEn, titleBn: b.nameBn }, locale)} · {b.students}</option>
                ))}
              </Select>
            </Field>
          )}
        </section>

        <section className="grid gap-4 rounded-card border border-border bg-card p-4">
          <Field label={t("courses.staff.money")}>
            <Select value={money} onChange={(e) => setMoney(e.target.value as Money)}>
              <option value="FREE">{t("courses.staff.moneyFree")}</option>
              <option value="FULL">{t("courses.staff.moneyFull")}</option>
              <option value="CUSTOM">{t("courses.staff.moneyCustom")}</option>
            </Select>
          </Field>
          {money === "FULL" ? (
            <Field label={t("courses.staff.agreedAmount")} hint={t("courses.staff.agreedHint")}>
              <NumberInput min={1} step={1} value={total || ""} onChange={(e) => setTotal(Number(e.target.value) || 0)} />
            </Field>
          ) : null}
          {money === "CUSTOM" ? (
            <div className="grid gap-3">
              <p className="text-meta text-muted">{t("courses.staff.customHint")}</p>
              {parts.map((part, index) => (
                <div key={index} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                  <Field label={t("courses.staff.partAmount")}>
                    <NumberInput min={1} step={1} value={part.amount || ""} onChange={(e) => setParts(parts.map((p, i) => (i === index ? { ...p, amount: Number(e.target.value) || 0 } : p)))} />
                  </Field>
                  <Field label={t("courses.staff.partDueOn")}>
                    <DateTimeInput dateOnly value={`${part.dueOn}T00:00:00+06:00`} onChange={(iso) => setParts(parts.map((p, i) => (i === index && iso ? { ...p, dueOn: new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 10) } : p)))} />
                  </Field>
                  {parts.length > 1 ? (
                    <Button variant="ghost" size="sm" onClick={() => setParts(parts.filter((_, i) => i !== index))}>{t("courses.staff.removePart")}</Button>
                  ) : null}
                </div>
              ))}
              <div>
                <Button variant="secondary" size="sm" onClick={() => setParts([...parts, { amount: 0, dueOn: dhakaToday() }])}>{t("courses.staff.addPart")}</Button>
              </div>
              <p className="text-body">{t("courses.staff.customTotal", { amount: formatMoney(parts.reduce((s, p) => s + p.amount, 0), locale) ?? "" })}</p>
            </div>
          ) : null}
        </section>

        <div className="flex justify-end">
          <Button type="submit" disabled={!valid} loading={grant.isPending}>{t("courses.staff.grantAction")}</Button>
        </div>
      </form>
    </>
  );
}
