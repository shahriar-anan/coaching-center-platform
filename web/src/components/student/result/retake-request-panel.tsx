"use client";

import { useState } from "react";
import { CircleAlert, Clock, Hourglass, Mail, MapPin, Phone, RotateCcw } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { useToast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/format";
import { useMyRetakeRequest, useRequestRetake } from "@/lib/api/exam/retake-requests";

const MAX_REASON = 500;

type Mode = "ask" | "pending" | "declined";

/** The panel's colours by state: amber to catch the eye, calm blue once sent, red-orange when declined. Each has a dark-mode twin. */
const LOOK: Record<Mode, { card: string; icon: string; sub: string }> = {
  ask: {
    card: "border-[#f2b24a] bg-[linear-gradient(135deg,#fff6e3,#fdeac2)] text-[#3d2a08] dark:border-[#8a5a12] dark:bg-[linear-gradient(135deg,#2f2412,#3a2b12)] dark:text-[#f6e3bd]",
    icon: "bg-[#f59e0b] text-[#2b1700]",
    sub: "text-[#5a4320] dark:text-[#e0cba0]",
  },
  pending: {
    card: "border-[#9db9e0] bg-[linear-gradient(135deg,#eaf1fb,#dbe7f7)] text-[#0b2644] dark:border-[#34507a] dark:bg-[linear-gradient(135deg,#17263b,#1b2d47)] dark:text-[#e8edf4]",
    icon: "bg-[#1e4c8a] text-white dark:bg-[#3a74c9]",
    sub: "text-[#3d4b61] dark:text-[#b4c0d1]",
  },
  declined: {
    card: "border-[#e9a28a] bg-[linear-gradient(135deg,#fff0ea,#fbddd2)] text-[#4a1a07] dark:border-[#8a3b22] dark:bg-[linear-gradient(135deg,#2f1a14,#3a2018)] dark:text-[#f6d6cb]",
    icon: "bg-[#c2410c] text-white",
    sub: "text-[#6e2a10] dark:text-[#e8c0b0]",
  },
};

/**
 * The student's retake request on a written exam: ask for one, see that it is waiting, or read the centre's note when it was
 * declined. Each state carries SYMAM LAW's contact details. The panel is hidden when no request can be made.
 */
export function RetakeRequestPanel({ examId, enabled }: { examId: string; enabled: boolean }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const state = useMyRetakeRequest(examId, enabled);
  const send = useRequestRetake(examId);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [failed, setFailed] = useState(false);

  const data = state.data;
  if (!enabled || !data) return null;
  const request = data.request;
  const pending = request?.status === "PENDING";
  const declined = request?.status === "DECLINED";
  if (!pending && !data.canRequest) return null;

  async function submit() {
    setFailed(false);
    try {
      await send.mutateAsync(reason);
      setOpen(false);
      setReason("");
      toast({ title: t("result.retake.sent"), tone: "ok" });
    } catch {
      setFailed(true);
    }
  }

  const mode: Mode = pending ? "pending" : declined ? "declined" : "ask";
  const look = LOOK[mode];
  const Icon = pending ? Hourglass : declined ? CircleAlert : RotateCcw;

  return (
    <section className={`grid gap-3 rounded-card border-2 p-5 ${look.card}`}>
      <div className="flex items-start gap-4">
        <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-control ${look.icon}`}>
          <Icon className="size-5" />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 className="flex flex-wrap items-center gap-2 text-card-title font-extrabold">
            {mode === "ask" ? t("result.retake.title") : t("result.retake.heading")}
            {pending ? <Pill tone="warn">{t("result.retake.statusPending")}</Pill> : null}
            {declined ? <Pill tone="danger">{t("result.retake.statusDeclined")}</Pill> : null}
          </h2>
          <p className={`text-body ${look.sub}`}>{pending ? t("result.retake.pending") : declined ? t("result.retake.declined") : t("result.retake.body")}</p>
        </div>
      </div>

      {declined && request?.decisionNote ? (
        <p className="whitespace-pre-line rounded-control bg-white/60 px-4 py-3 text-body dark:bg-black/25">{request.decisionNote}</p>
      ) : null}

      {pending && request ? (
        <div className="grid gap-1.5">
          <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-meta font-bold" aria-label={t("result.retake.heading")}>
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[#1e4c8a] text-[11px] text-white dark:bg-[#3a74c9]">✓</span>
              {t("result.retake.stepSent")}
            </li>
            <li aria-hidden="true" className="h-0.5 w-6 bg-[#1e4c8a]/40" />
            <li className="flex items-center gap-1.5" aria-current="step">
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-[#1e4c8a] text-[11px] text-white dark:bg-[#3a74c9]">2</span>
              {t("result.retake.stepCentre")}
            </li>
            <li aria-hidden="true" className="h-0.5 w-6 bg-current opacity-25" />
            <li className="flex items-center gap-1.5 opacity-70">
              <span aria-hidden="true" className="grid size-5 place-items-center rounded-full border-2 border-current text-[11px]">3</span>
              {t("result.retake.stepDecision")}
            </li>
          </ol>
          <p className={`text-meta ${look.sub}`}>{t("result.retake.sentAt", { time: formatDateTime(request.requestedAt, locale) })}</p>
        </div>
      ) : data.canRequest ? (
        <div>
          {mode === "ask" ? (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex min-h-12 items-center justify-center rounded-control bg-[#f59e0b] px-6 text-label font-extrabold text-[#2b1700] shadow-[0_2px_0_#b45309] transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b45309] active:translate-y-px active:shadow-none"
            >
              {t("result.retake.request")}
            </button>
          ) : (
            <Button variant="secondary" onClick={() => setOpen(true)}>
              {t("result.retake.request")}
            </Button>
          )}
        </div>
      ) : null}

      <ContactBlock />

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={t("result.retake.dialogTitle")}
        description={t("result.retake.dialogBody")}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={send.isPending}>
              {t("common.actions.cancel")}
            </Button>
            <Button loading={send.isPending} disabled={send.isPending} onClick={() => void submit()}>
              {t("result.retake.send")}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <Field label={t("result.retake.reasonLabel")} hint={t("result.retake.reasonHint")}>
            <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={4} maxLength={MAX_REASON} />
          </Field>
          {failed ? (
            <p role="alert" className="text-meta text-danger">
              {t("result.retake.failed")}
            </p>
          ) : null}
        </div>
      </Dialog>
    </section>
  );
}

/** SYMAM LAW's contact details, from the same copy as the site footer. */
function ContactBlock() {
  const { t } = useLocale();
  const rows = [
    { icon: Phone, value: t("common.footer.phone") },
    { icon: Mail, value: t("common.footer.email") },
    { icon: Clock, value: t("common.footer.hours") },
    { icon: MapPin, value: t("common.footer.location") },
  ];
  return (
    <div className="grid gap-2 border-t border-current/15 pt-3">
      <p className="text-meta font-bold opacity-80">{t("result.retake.contactHeading")}</p>
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-meta">
        {rows.map(({ icon: Icon, value }) => (
          <li key={value} className="flex items-start gap-2">
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 opacity-70" />
            <span className="min-w-0 break-words">{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}


/** A small status chip for an exam row: a pending or declined retake request. Nothing for any other state. */
export function RetakeStatusChip({ examId, enabled }: { examId: string; enabled: boolean }) {
  const { t } = useLocale();
  const state = useMyRetakeRequest(examId, enabled);
  const status = state.data?.request?.status;
  if (status === "PENDING") return <div className="flex"><Pill tone="warn">{t("result.retake.chipRequested")}</Pill></div>;
  if (status === "DECLINED" && state.data?.canRequest) return <div className="flex"><Pill tone="danger">{t("result.retake.chipDeclined")}</Pill></div>;
  return null;
}
