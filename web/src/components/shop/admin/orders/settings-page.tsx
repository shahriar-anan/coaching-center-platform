"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { useLocale } from "@/i18n/locale-context";
import { useRole } from "@/lib/auth/guards";
import { useShopErrorText } from "@/lib/api/shop/client";
import {
  useCouriers,
  useSaveCourier,
  useSaveShopSettings,
  useShopSettings,
  useStaffSections,
} from "@/lib/api/shop/admin-orders";
import type { Courier, ShopSettings } from "@/lib/api/shop/types";
import { titleOf } from "@/components/shop/kit/shop-text";
import { Panel } from "./panel";
import { shopCaps } from "./shop-caps";

/** The settings that are typed as numbers. The form keeps them as text while they are being typed. */
type NumberKey = "insideFee" | "outsideFee" | "freeFrom" | "codMaxOpen" | "codBlockAfterReturns" | "lowStockDefault" | "newDays" | "bestCount";
type Draft = Omit<ShopSettings, NumberKey | "homepageSectionId"> & { [K in NumberKey]: string } & { homepageSectionId: string };

/** Settings that may be left empty (no free delivery, no automatic COD block). */
const OPTIONAL: NumberKey[] = ["freeFrom", "codBlockAfterReturns"];
const REQUIRED: NumberKey[] = ["insideFee", "outsideFee", "codMaxOpen", "lowStockDefault", "newDays", "bestCount"];

const numberText = (value: number | null | undefined) => (value == null ? "" : String(value));

function toDraft(settings: ShopSettings): Draft {
  return {
    ...settings,
    insideFee: numberText(settings.insideFee),
    outsideFee: numberText(settings.outsideFee),
    freeFrom: numberText(settings.freeFrom),
    codMaxOpen: numberText(settings.codMaxOpen),
    codBlockAfterReturns: numberText(settings.codBlockAfterReturns),
    lowStockDefault: numberText(settings.lowStockDefault),
    newDays: numberText(settings.newDays),
    bestCount: numberText(settings.bestCount),
    homepageSectionId: settings.homepageSectionId ?? "",
  };
}

function toSettings(draft: Draft): ShopSettings {
  const required = (value: string) => Number(value.trim());
  const optional = (value: string) => (value.trim() === "" ? null : Number(value.trim()));
  return {
    ...draft,
    insideFee: required(draft.insideFee),
    outsideFee: required(draft.outsideFee),
    freeFrom: optional(draft.freeFrom),
    codMaxOpen: required(draft.codMaxOpen),
    codBlockAfterReturns: optional(draft.codBlockAfterReturns),
    lowStockDefault: required(draft.lowStockDefault),
    newDays: required(draft.newDays),
    bestCount: required(draft.bestCount),
    homepageSectionId: draft.homepageSectionId || null,
  };
}

/** A whole number, 0 or more, for each numeric setting; an empty optional one is fine. */
function isValidNumber(value: string, optional: boolean): boolean {
  if (value.trim() === "") return optional;
  const n = Number(value.trim());
  return Number.isInteger(n) && n >= 0;
}

function draftIsValid(draft: Draft): boolean {
  return (
    REQUIRED.every((key) => isValidNumber(draft[key], false)) && OPTIONAL.every((key) => isValidNumber(draft[key], true))
  );
}

/** One switch with its hint under it, on the settings cards. */
function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
  disabled: boolean;
}) {
  return (
    <div className="grid gap-1">
      <Switch checked={checked} onCheckedChange={onChange} label={label} showLabel disabled={disabled} />
      {hint ? <p className="text-meta text-muted">{hint}</p> : null}
    </div>
  );
}

/** A settings card: a title, the read-only note for those who may not change it, and the fields. */
function Card({ title, children }: { title: string; children: ReactNode }) {
  return <Panel title={title}>{children}</Panel>;
}

function SettingsForm({ initial, canSave }: { initial: ShopSettings; canSave: boolean }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const errorText = useShopErrorText();
  const sections = useStaffSections();
  const save = useSaveShopSettings();
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const valid = draftIsValid(draft);
  const locked = !canSave;

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  /** A numeric field: text while typing, checked when saved. */
  function numberField(key: NumberKey, label: string, hint?: string) {
    const bad = !isValidNumber(draft[key], OPTIONAL.includes(key));
    return (
      <Field label={label} hint={hint} error={bad ? t("shopAdmin.settings.invalidNumber") : undefined}>
        <NumberInput
          min={0}
          step={1}
          inputMode="numeric"
          value={draft[key]}
          disabled={locked}
          invalid={bad}
          onChange={(event) => set(key, event.target.value)}
        />
      </Field>
    );
  }

  function textField(key: keyof Draft & string, label: string, hint?: string) {
    return (
      <Field label={label} hint={hint}>
        <TextInput value={String(draft[key] ?? "")} disabled={locked} onChange={(event) => set(key, event.target.value as never)} />
      </Field>
    );
  }

  async function onSave() {
    try {
      await save.mutateAsync(toSettings(draft));
      toast({ title: t("shopAdmin.settings.saved"), tone: "ok" });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  const sectionOptions = (sections.data ?? []).map((section) => ({ id: section.id, label: titleOf(section, locale) }));

  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave && valid) void onSave();
      }}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t("shopAdmin.settings.cards.delivery")}>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {numberField("insideFee", t("shopAdmin.settings.delivery.insideFee"))}
            {numberField("outsideFee", t("shopAdmin.settings.delivery.outsideFee"))}
          </div>
          {numberField("freeFrom", t("shopAdmin.settings.delivery.freeFrom"), t("shopAdmin.settings.delivery.freeFromHint"))}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {textField("insideDaysEn", t("shopAdmin.settings.delivery.insideDaysEn"))}
            {textField("insideDaysBn", t("shopAdmin.settings.delivery.insideDaysBn"))}
            {textField("outsideDaysEn", t("shopAdmin.settings.delivery.outsideDaysEn"))}
            {textField("outsideDaysBn", t("shopAdmin.settings.delivery.outsideDaysBn"))}
          </div>
        </Card>

        <Card title={t("shopAdmin.settings.cards.cod")}>
          <Toggle
            checked={draft.codEnabled}
            onChange={(next) => set("codEnabled", next)}
            label={t("shopAdmin.settings.cod.enabled")}
            disabled={locked}
          />
          <Toggle
            checked={draft.codAdvance}
            onChange={(next) => set("codAdvance", next)}
            label={t("shopAdmin.settings.cod.advance")}
            disabled={locked}
          />
          {numberField("codMaxOpen", t("shopAdmin.settings.cod.maxOpen"))}
          {numberField("codBlockAfterReturns", t("shopAdmin.settings.cod.blockAfter"), t("shopAdmin.settings.cod.blockHint"))}
        </Card>

        <Card title={t("shopAdmin.settings.cards.pickup")}>
          <Toggle
            checked={draft.pickupEnabled}
            onChange={(next) => set("pickupEnabled", next)}
            label={t("shopAdmin.settings.pickup.enabled")}
            disabled={locked}
          />
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {textField("pickupAddressEn", t("shopAdmin.settings.pickup.addressEn"))}
            {textField("pickupAddressBn", t("shopAdmin.settings.pickup.addressBn"))}
            {textField("pickupHoursEn", t("shopAdmin.settings.pickup.hoursEn"))}
            {textField("pickupHoursBn", t("shopAdmin.settings.pickup.hoursBn"))}
          </div>
        </Card>

        <Card title={t("shopAdmin.settings.cards.slipSender")}>
          <p className="text-meta text-muted">{t("shopAdmin.settings.slip.hint")}</p>
          {textField("slipSenderName", t("shopAdmin.settings.slip.name"))}
          {textField("slipSenderPhone", t("shopAdmin.settings.slip.phone"))}
          <Field label={t("shopAdmin.settings.slip.address")}>
            <Textarea rows={2} maxLength={300} value={draft.slipSenderAddress} disabled={locked} onChange={(event) => set("slipSenderAddress", event.target.value)} />
          </Field>
        </Card>

        <Card title={t("shopAdmin.settings.cards.refundPolicy")}>
          <p className="text-meta text-muted">{t("shopAdmin.settings.refund.hint")}</p>
          <Field label={t("shopAdmin.settings.refund.en")}>
            <Textarea rows={6} maxLength={4000} value={draft.refundPolicyEn} disabled={locked} onChange={(event) => set("refundPolicyEn", event.target.value)} />
          </Field>
          <Field label={t("shopAdmin.settings.refund.bn")}>
            <Textarea rows={6} maxLength={4000} value={draft.refundPolicyBn} disabled={locked} onChange={(event) => set("refundPolicyBn", event.target.value)} />
          </Field>
        </Card>

        <Card title={t("shopAdmin.settings.cards.orders")}>
          {textField("orderPrefix", t("shopAdmin.settings.orders.prefix"), t("shopAdmin.settings.orders.prefixHint"))}
          <Field label={t("shopAdmin.settings.orders.footerEn")}>
            <Textarea rows={2} value={draft.invoiceFooterEn} disabled={locked} onChange={(event) => set("invoiceFooterEn", event.target.value)} />
          </Field>
          <Field label={t("shopAdmin.settings.orders.footerBn")}>
            <Textarea rows={2} value={draft.invoiceFooterBn} disabled={locked} onChange={(event) => set("invoiceFooterBn", event.target.value)} />
          </Field>
        </Card>

        <Card title={t("shopAdmin.settings.cards.badges")}>
          <div className="grid items-start gap-4 sm:grid-cols-3">
            {numberField("newDays", t("shopAdmin.settings.badges.newDays"))}
            {numberField("bestCount", t("shopAdmin.settings.badges.bestCount"))}
            {numberField("lowStockDefault", t("shopAdmin.settings.badges.lowStock"), t("shopAdmin.settings.badges.lowStockHint"))}
          </div>
        </Card>

        <Card title={t("shopAdmin.settings.cards.reviews")}>
          <Toggle
            checked={draft.reviewsEnabled}
            onChange={(next) => set("reviewsEnabled", next)}
            label={t("shopAdmin.settings.reviews.enabled")}
            disabled={locked}
          />
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field label={t("shopAdmin.settings.reviews.who")}>
              <Select value={draft.reviewsWho} disabled={locked} onChange={(event) => set("reviewsWho", event.target.value as ShopSettings["reviewsWho"])}>
                <option value="BUYERS">{t("shopAdmin.settings.reviews.whoBuyers")}</option>
                <option value="SIGNED_IN">{t("shopAdmin.settings.reviews.whoSigned")}</option>
              </Select>
            </Field>
            <Field label={t("shopAdmin.settings.reviews.moderation")}>
              <Select
                value={draft.reviewsModeration}
                disabled={locked}
                onChange={(event) => set("reviewsModeration", event.target.value as ShopSettings["reviewsModeration"])}
              >
                <option value="APPROVE_FIRST">{t("shopAdmin.settings.reviews.moderationApprove")}</option>
                <option value="PUBLISH_AT_ONCE">{t("shopAdmin.settings.reviews.moderationPublish")}</option>
              </Select>
            </Field>
          </div>
          <Toggle
            checked={draft.reviewsText}
            onChange={(next) => set("reviewsText", next)}
            label={t("shopAdmin.settings.reviews.text")}
            hint={t("shopAdmin.settings.reviews.textHint")}
            disabled={locked}
          />
          <Toggle
            checked={draft.reviewsOnCards}
            onChange={(next) => set("reviewsOnCards", next)}
            label={t("shopAdmin.settings.reviews.onCards")}
            disabled={locked}
          />
        </Card>

        <Card title={t("shopAdmin.settings.cards.studentPrice")}>
          <Toggle
            checked={draft.studentPriceEnabled}
            onChange={(next) => set("studentPriceEnabled", next)}
            label={t("shopAdmin.settings.studentPrice.enabled")}
            hint={t("shopAdmin.settings.studentPrice.hint")}
            disabled={locked}
          />
        </Card>

        <Card title={t("shopAdmin.settings.cards.homepage")}>
          <Toggle
            checked={draft.homepageRow}
            onChange={(next) => set("homepageRow", next)}
            label={t("shopAdmin.settings.homepage.enabled")}
            hint={t("shopAdmin.settings.homepage.hint")}
            disabled={locked}
          />
          <Field label={t("shopAdmin.settings.homepage.section")}>
            <Select value={draft.homepageSectionId} disabled={locked} onChange={(event) => set("homepageSectionId", event.target.value)}>
              <option value="">{t("shopAdmin.settings.homepage.none")}</option>
              {sectionOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </Select>
          </Field>
        </Card>
      </div>

      {locked ? <p className="text-meta text-muted">{t("shopAdmin.common.readOnly")}</p> : null}
      {canSave && !valid ? <p role="alert" className="text-meta text-danger">{t("shopAdmin.settings.invalidNumbers")}</p> : null}
      {canSave ? (
        <div>
          <Button type="submit" loading={save.isPending} disabled={!valid}>
            {t("shopAdmin.settings.save")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

/** The couriers: their names and tracking links. Only the Master Admin can add, change or turn them off. */
function CouriersPanel({ canEdit }: { canEdit: boolean }) {
  const { t } = useLocale();
  const couriers = useCouriers();
  const [editing, setEditing] = useState<Courier | "new" | null>(null);
  const save = useSaveCourier();
  const { toast } = useToast();
  const errorText = useShopErrorText();

  async function toggleActive(courier: Courier) {
    try {
      await save.mutateAsync({
        id: courier.id,
        input: { name: courier.name, trackingUrl: courier.trackingUrl ?? null, active: !courier.active, position: courier.position },
      });
    } catch (error) {
      toast({ title: errorText(error), tone: "danger" });
    }
  }

  return (
    <Panel
      title={t("shopAdmin.settings.cards.couriers")}
      action={
        canEdit ? (
          <Button variant="secondary" size="sm" onClick={() => setEditing("new")}>
            {t("shopAdmin.settings.couriers.add")}
          </Button>
        ) : null
      }
    >
      <p className="text-meta text-muted">{t("shopAdmin.settings.couriers.hint")}</p>
      {couriers.isError && !couriers.data ? (
        <ErrorState onRetry={() => void couriers.refetch()} message={t("shopAdmin.settings.loadFailed")} error={couriers.error} />
      ) : (couriers.data ?? []).length === 0 ? (
        <p className="text-meta text-muted">{t("shopAdmin.settings.couriers.empty")}</p>
      ) : (
        <ul>
          {(couriers.data ?? []).map((courier) => (
            <li key={courier.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3 last:border-0">
              <span className="grid min-w-0 gap-1">
                <span className="font-medium">{courier.name}</span>
                {courier.trackingUrl ? <span className="truncate text-meta text-muted">{courier.trackingUrl}</span> : null}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <Pill tone={courier.active ? "ok" : "muted"}>
                  {courier.active ? t("shopAdmin.settings.couriers.active") : t("shopAdmin.settings.couriers.inactive")}
                </Pill>
                {canEdit ? (
                  <>
                    <Button variant="ghost" size="sm" onClick={() => setEditing(courier)}>
                      {t("shopAdmin.settings.couriers.edit")}
                    </Button>
                    <Button variant="ghost" size="sm" loading={save.isPending} onClick={() => void toggleActive(courier)}>
                      {courier.active ? t("shopAdmin.settings.couriers.deactivate") : t("shopAdmin.settings.couriers.activate")}
                    </Button>
                  </>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {editing ? (
        <CourierDialog
          key={editing === "new" ? "new" : editing.id}
          courier={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Panel>
  );
}

/** Add or change one courier. The tracking link may hold {code}, replaced by the order's tracking code. */
function CourierDialog({ courier, onClose }: { courier: Courier | null; onClose: () => void }) {
  const { t } = useLocale();
  const save = useSaveCourier();
  const errorText = useShopErrorText();
  const [name, setName] = useState(courier?.name ?? "");
  const [trackingUrl, setTrackingUrl] = useState(courier?.trackingUrl ?? "");
  const [active, setActive] = useState(courier?.active ?? true);

  async function confirm() {
    try {
      await save.mutateAsync({
        id: courier?.id,
        input: {
          name: name.trim(),
          trackingUrl: trackingUrl.trim() || null,
          active,
          position: courier?.position ?? 0,
        },
      });
    } catch (error) {
      throw new Error(errorText(error));
    }
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={courier ? t("shopAdmin.settings.couriers.dialogEdit") : t("shopAdmin.settings.couriers.dialogAdd")}
      confirmLabel={t("shopAdmin.settings.couriers.save")}
      confirmDisabled={name.trim().length === 0}
      onConfirm={confirm}
    >
      <Field label={t("shopAdmin.settings.couriers.name")} required>
        <TextInput maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label={t("shopAdmin.settings.couriers.trackingUrl")} hint={t("shopAdmin.settings.couriers.trackingHint")}>
        <TextInput maxLength={300} value={trackingUrl} onChange={(event) => setTrackingUrl(event.target.value)} />
      </Field>
      <Toggle checked={active} onChange={setActive} label={t("shopAdmin.settings.couriers.active")} disabled={false} />
    </ConfirmDialog>
  );
}

/** The bookstore settings: one form of cards, read-only without the Master Admin's money permission, plus the couriers. */
export function ShopSettingsPage() {
  const { t } = useLocale();
  const { role } = useRole();
  const caps = shopCaps(role);
  const settings = useShopSettings();

  if (settings.isPending) {
    return <Skeleton variant="card" count={3} />;
  }
  if (settings.isError && !settings.data) {
    return <ErrorState onRetry={() => void settings.refetch()} message={t("shopAdmin.settings.loadFailed")} error={settings.error} />;
  }
  if (!settings.data) {
    return null;
  }

  return (
    <div className="grid gap-6">
      <PageHeader title={t("shopAdmin.settings.title")} />
      <p className="text-meta text-muted">{t("shopAdmin.settings.intro")}</p>
      <SettingsForm initial={settings.data} canSave={caps.money} />
      <CouriersPanel canEdit={caps.money} />
    </div>
  );
}
