"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ErrorState } from "@/components/ui/error-state";
import { Field } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { NumberInput } from "@/components/ui/number-input";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { ApiError } from "@/lib/api/errors";
import { useLocale, type Locale } from "@/i18n/locale-context";
import { formatDate } from "@/lib/format";
import { useRole } from "@/lib/auth/guards";
import { useUnsavedChangesGuard } from "@/lib/hooks/use-unsaved-changes-guard";
import {
  STORY_LIMITS,
  STORY_TRACKS,
  storyText,
  useDeleteStory,
  useSaveStory,
  useStaffSuccessStory,
  useStoryPhoto,
  useStoryVisibility,
  type StaffStory,
  type StoryInput,
  type StoryTrack,
} from "@/lib/api/content/success-stories";
import { StoryCard } from "@/components/content/stories/story-parts";
import { useStaffPhotoUrl } from "@/components/staff/site/story-staff-photo";

type Errors = Record<string, string>;

/** The form's text: every field a string, so empty boxes stay controlled. */
type Draft = {
  track: StoryTrack;
  nameBn: string;
  nameEn: string;
  titleBn: string;
  titleEn: string;
  examBn: string;
  examEn: string;
  resultYear: string;
  meritRank: string;
  quoteBn: string;
  quoteEn: string;
  storyBn: string;
  storyEn: string;
  focusX: number;
  focusY: number;
};

const EMPTY: Draft = {
  track: "BJS",
  nameBn: "",
  nameEn: "",
  titleBn: "",
  titleEn: "",
  examBn: "",
  examEn: "",
  resultYear: "",
  meritRank: "",
  quoteBn: "",
  quoteEn: "",
  storyBn: "",
  storyEn: "",
  focusX: 50,
  focusY: 30,
};

const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

function toDraft(story: StaffStory): Draft {
  return {
    track: story.track,
    nameBn: story.nameBn,
    nameEn: story.nameEn ?? "",
    titleBn: story.titleBn,
    titleEn: story.titleEn ?? "",
    examBn: story.examBn ?? "",
    examEn: story.examEn ?? "",
    resultYear: story.resultYear ? String(story.resultYear) : "",
    meritRank: story.meritRank ? String(story.meritRank) : "",
    quoteBn: story.quoteBn ?? "",
    quoteEn: story.quoteEn ?? "",
    storyBn: story.storyBn ?? "",
    storyEn: story.storyEn ?? "",
    focusX: story.focusX,
    focusY: story.focusY,
  };
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

function toInput(draft: Draft): StoryInput {
  return {
    track: draft.track,
    nameBn: draft.nameBn.trim(),
    nameEn: orNull(draft.nameEn),
    titleBn: draft.titleBn.trim(),
    titleEn: orNull(draft.titleEn),
    examBn: orNull(draft.examBn),
    examEn: orNull(draft.examEn),
    resultYear: draft.resultYear ? Number(draft.resultYear) : null,
    meritRank: draft.meritRank ? Number(draft.meritRank) : null,
    quoteBn: orNull(draft.quoteBn),
    quoteEn: orNull(draft.quoteEn),
    storyBn: orNull(draft.storyBn),
    storyEn: orNull(draft.storyEn),
    focusX: draft.focusX,
    focusY: draft.focusY,
  };
}

type Translate = ReturnType<typeof useLocale>["t"];

/** The API's checks, run before a save so most refusals show at once on their fields. */
function check(draft: Draft, t: Translate): Errors {
  const errors: Errors = {};
  const text = (key: keyof Draft, max: number, required: boolean) => {
    const value = String(draft[key]).trim();
    if (!value) {
      if (required) errors[key] = t("successStories.staff.required");
      return;
    }
    if (value.length > max) errors[key] = t("successStories.staff.max", { max });
  };
  const anyEnglish = [draft.nameEn, draft.titleEn, draft.examEn, draft.quoteEn, draft.storyEn].some((value) => value.trim() !== "");
  text("nameBn", STORY_LIMITS.name, true);
  text("titleBn", STORY_LIMITS.title, true);
  text("nameEn", STORY_LIMITS.name, anyEnglish);
  text("titleEn", STORY_LIMITS.title, anyEnglish);
  text("examBn", STORY_LIMITS.exam, false);
  text("examEn", STORY_LIMITS.exam, false);
  text("quoteBn", STORY_LIMITS.quote, false);
  text("quoteEn", STORY_LIMITS.quote, false);
  text("storyBn", STORY_LIMITS.story, false);
  text("storyEn", STORY_LIMITS.story, false);
  const maxYear = new Date().getFullYear() + 1;
  if (draft.resultYear && (Number(draft.resultYear) < 1990 || Number(draft.resultYear) > maxYear)) errors.resultYear = `1990–${maxYear}`;
  if (draft.meritRank && (Number(draft.meritRank) < 1 || Number(draft.meritRank) > 99999)) errors.meritRank = "1–99999";
  return errors;
}

/** A character counter under a box, red when over. */
function Counter({ value, max }: { value: string; max: number }) {
  const { t } = useLocale();
  const n = value.trim().length;
  return <span className={cn("text-meta tabular-nums", n > max ? "text-danger" : "text-muted")}>{t("successStories.staff.counter", { n, max })}</span>;
}

/**
 * The face picker: the whole photo with a crosshair at the focus point. A click or tap moves the point; the arrow keys nudge it by
 * 2%. The round crops on the site keep that point in the middle.
 */
function FocusPicker({ src, x, y, onChange }: { src: string; x: number; y: number; onChange: (x: number, y: number) => void }) {
  const { t } = useLocale();
  const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
  const pick = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onChange(clamp(((event.clientX - box.left) / box.width) * 100), clamp(((event.clientY - box.top) / box.height) * 100));
  };
  const nudge = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(clamp(x + step[0]), clamp(y + step[1]));
  };
  return (
    <button
      type="button"
      onClick={pick}
      onKeyDown={nudge}
      aria-label={t("successStories.staff.focusLabel", { x, y })}
      className="relative block w-full max-w-xs cursor-crosshair overflow-hidden rounded-card border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob of the staff photo */}
      <img src={src} alt="" className="block h-auto w-full select-none" draggable={false} />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]"
        style={{ left: `${x}%`, top: `${y}%` }}
      />
    </button>
  );
}

/**
 * The staff editor for one success story (23 Dec 2026): basics, the student's words in Bangla and English, the photo with its face
 * point, and publishing with the consent tick. A live card on the side shows what the homepage will show. A new story is saved
 * first; the photo and publishing come after, on the story's own page.
 */
export function SuccessStoryEditor({ id }: { id?: string }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const role = useRole();
  const query = useStaffSuccessStory(id);
  const save = useSaveStory();
  const photo = useStoryPhoto();
  const visibility = useStoryVisibility();
  const remove = useDeleteStory();
  const story = query.data ?? null;
  const baseline = useMemo(() => (story ? toDraft(story) : EMPTY), [story]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [consent, setConsent] = useState(false);
  const [previewLocale, setPreviewLocale] = useState<Locale>("bn");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const loadedFor = useRef<string | null>(null);
  const photoSrc = useStaffPhotoUrl(story?.photoUrl);

  // Start from the saved story once it loads (and again after a save brings a new version).
  useEffect(() => {
    const key = story ? `${story.id}:${story.updatedAt}` : "new";
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    setDraft(baseline);
  }, [baseline, story]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useUnsavedChangesGuard(dirty);

  const patch = (next: Partial<Draft>) => setDraft((current) => ({ ...current, ...next }));

  const failed = (failure: unknown) => {
    if (failure instanceof ApiError && failure.fieldErrors && failure.fieldErrors.length > 0) {
      setErrors(Object.fromEntries(failure.fieldErrors.map((item) => [item.field, item.message])));
      toast({ title: t("successStories.staff.fixFields"), tone: "danger" });
      return;
    }
    toast({ title: t("staffAdmin.errors.generic"), tone: "danger" });
  };

  const submit = () => {
    const found = check(draft, t);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast({ title: t("successStories.staff.fixFields"), tone: "danger" });
      return;
    }
    save.mutate(
      { ...toInput(draft), id },
      {
        onSuccess: (saved) => {
          setErrors({});
          if (!id) {
            // The new story's page: the photo and publishing are there. The guard is off: the draft is saved.
            loadedFor.current = null;
            toast({ title: t("successStories.staff.created"), tone: "ok" });
            router.replace(`/staff/success-stories/${saved.id}`);
            return;
          }
          toast({ title: t("successStories.staff.saved"), tone: "ok" });
        },
        onError: failed,
      },
    );
  };

  const upload = (file: File | null) => {
    if (!id) return;
    photo.mutate(
      { id, file },
      {
        onSuccess: () => {
          setErrors((current) => ({ ...current, file: "", photo: "" }));
          toast({ title: t(file ? "successStories.staff.photoUploaded" : "successStories.staff.photoRemoved"), tone: "ok" });
        },
        onError: failed,
      },
    );
  };

  const setVisible = (publish: boolean) => {
    if (!id) return;
    visibility.mutate(
      { id, action: publish ? "publish" : "hide", consent },
      {
        onSuccess: () => toast({ title: t(publish ? "successStories.staff.publishedToast" : "successStories.staff.hiddenToast"), tone: "ok" }),
        onError: failed,
      },
    );
  };

  if (id && query.isPending) return <Skeleton variant="rows" count={5} />;
  if (id && query.isError) return <ErrorState onRetry={() => void query.refetch()} error={query.error} />;

  const title = id ? t("successStories.staff.edit") : t("successStories.staff.newTitle");
  const preview = {
    ...toInput(draft),
    id: id ?? "draft",
    nameBn: draft.nameBn.trim() || t("successStories.staff.name"),
    titleBn: draft.titleBn.trim() || t("successStories.staff.titlePlaceholder"),
    photoUrl: story?.photoUrl ?? null,
    thumbUrl: story?.thumbUrl ?? null,
  };
  const needsConsent = !story?.consentAt;
  const canPublish = Boolean(story?.photoUrl) && !dirty && (!needsConsent || consent);

  const pair = (key: "name" | "title" | "exam", label: string, max: number, placeholder?: [string, string], requiredBn = false) => (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={`${label} (${t("successStories.staff.bangla")})`} error={errors[`${key}Bn`]} required={requiredBn}>
        <TextInput
          value={draft[`${key}Bn`]}
          maxLength={max + 20}
          placeholder={placeholder?.[0]}
          lang="bn"
          onChange={(event) => patch({ [`${key}Bn`]: event.target.value } as Partial<Draft>)}
        />
      </Field>
      <Field label={`${label} (${t("successStories.staff.english")})`} error={errors[`${key}En`]}>
        <TextInput
          value={draft[`${key}En`]}
          maxLength={max + 20}
          placeholder={placeholder?.[1]}
          lang="en"
          onChange={(event) => patch({ [`${key}En`]: event.target.value } as Partial<Draft>)}
        />
      </Field>
    </div>
  );

  const words = (key: "quote" | "story", label: string, hint: string, max: number, rows: number) => (
    <div className="grid gap-4 lg:grid-cols-2">
      {(["Bn", "En"] as const).map((lang) => {
        const field = `${key}${lang}` as const;
        return (
          <Field
            key={lang}
            label={`${label} (${lang === "Bn" ? t("successStories.staff.bangla") : t("successStories.staff.english")})`}
            hint={hint}
            error={errors[field]}
          >
            <Textarea rows={rows} value={draft[field]} lang={lang === "Bn" ? "bn" : "en"} onChange={(event) => patch({ [field]: event.target.value } as Partial<Draft>)} />
          </Field>
        );
      })}
      <div className="-mt-2 flex justify-between lg:col-span-2">
        <Counter value={draft[`${key}Bn`]} max={max} />
        <Counter value={draft[`${key}En`]} max={max} />
      </div>
    </div>
  );

  return (
    <div className="grid gap-5">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: t("common.nav.dashboard"), href: "/staff" },
          { label: t("successStories.staff.title"), href: "/staff/success-stories" },
          { label: story ? storyText(story, "name", locale) : title },
        ]}
        actions={
          story ? <Pill tone={story.published ? "ok" : "muted"}>{story.published ? t("successStories.staff.published") : t("successStories.staff.hidden")}</Pill> : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="grid min-w-0 gap-5">
          <Card className="grid gap-4">
            <h2 className="text-card-title font-bold">{t("successStories.staff.sectionBasics")}</h2>
            <div role="radiogroup" aria-label={t("successStories.staff.trackLabel")} className="flex flex-wrap gap-2">
              {STORY_TRACKS.map((value) => {
                const on = draft.track === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => patch({ track: value })}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-full border px-5 text-label font-semibold",
                      "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                      fx.transition,
                      on ? "border-action bg-action text-on-action" : "border-border bg-card text-text hover:border-accent",
                    )}
                  >
                    {t(`successStories.staff.track${value}`)}
                  </button>
                );
              })}
            </div>
            {pair("name", t("successStories.staff.name"), STORY_LIMITS.name, undefined, true)}
            {pair("title", t("successStories.staff.titleField"), STORY_LIMITS.title, [t("successStories.staff.titlePlaceholder"), "Assistant Judge"], true)}
            {pair("exam", t("successStories.staff.exam"), STORY_LIMITS.exam, ["১৬তম বিজেএস", "16th BJS"])}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`${t("successStories.staff.year")} (${t("successStories.staff.optional")})`} error={errors.resultYear}>
                <NumberInput value={draft.resultYear} onChange={(event) => patch({ resultYear: event.target.value.replace(/\D/g, "").slice(0, 4) })} />
              </Field>
              <Field label={`${t("successStories.staff.meritRank")} (${t("successStories.staff.optional")})`} error={errors.meritRank}>
                <NumberInput value={draft.meritRank} onChange={(event) => patch({ meritRank: event.target.value.replace(/\D/g, "").slice(0, 5) })} />
              </Field>
            </div>
            <p className="text-meta text-muted">{t("successStories.staff.englishHint")}</p>
          </Card>

          <Card className="grid gap-4">
            <h2 className="text-card-title font-bold">{t("successStories.staff.sectionWords")}</h2>
            {words("quote", t("successStories.staff.quote"), t("successStories.staff.quoteHint"), STORY_LIMITS.quote, 2)}
            {words("story", t("successStories.staff.story"), t("successStories.staff.storyHint"), STORY_LIMITS.story, 8)}
          </Card>

          <div className="flex flex-wrap items-center gap-3">
            <Button loading={save.isPending} disabled={save.isPending || (Boolean(id) && !dirty)} onClick={submit}>
              {id ? t("successStories.staff.save") : t("successStories.staff.create")}
            </Button>
            <Button variant="ghost" href="/staff/success-stories">
              {t("successStories.staff.back")}
            </Button>
          </div>

          <Card className="grid gap-4">
            <h2 className="text-card-title font-bold">{t("successStories.staff.sectionPhoto")}</h2>
            {!id ? (
              <p className="text-meta text-muted">{t("successStories.staff.photoSaveFirst")}</p>
            ) : (
              <>
                <p className="text-meta text-muted">{t("successStories.staff.photoHint")}</p>
                <FileDrop accept="image" maxBytes={MAX_PHOTO_BYTES} onFile={(file) => upload(file)} uploading={photo.isPending} error={errors.file || errors.photo || undefined} />
                {story?.photoUrl && photoSrc ? (
                  <div className="grid gap-2">
                    <p className="text-label font-bold">{t("successStories.staff.focus")}</p>
                    <p className="text-meta text-muted">{t("successStories.staff.focusHint")}</p>
                    <FocusPicker src={photoSrc} x={draft.focusX} y={draft.focusY} onChange={(focusX, focusY) => patch({ focusX, focusY })} />
                  </div>
                ) : null}
                {story?.photoUrl ? (
                  <div className="grid justify-items-start gap-1">
                    <Button variant="secondary" disabled={story.published || photo.isPending} onClick={() => upload(null)}>
                      {t("successStories.staff.photoRemove")}
                    </Button>
                    {story.published ? <p className="text-meta text-muted">{t("successStories.staff.photoRemoveHidden")}</p> : null}
                  </div>
                ) : null}
              </>
            )}
          </Card>

          <Card className="grid gap-4">
            <h2 className="text-card-title font-bold">{t("successStories.staff.sectionPublish")}</h2>
            {!story ? (
              <p className="text-meta text-muted">{t("successStories.staff.saveFirst")}</p>
            ) : (
              <>
                {needsConsent ? (
                  <label className="flex items-start gap-3 text-body">
                    <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--action)]" />
                    <span>{t("successStories.staff.consent")}</span>
                  </label>
                ) : (
                  <p className="text-meta text-muted">{t("successStories.staff.consentDone", { date: formatDate(story.consentAt!, locale) })}</p>
                )}
                {errors.consent ? <p className="text-meta text-danger">{errors.consent}</p> : null}
                {!story.photoUrl ? <p className="text-meta text-warn">{t("successStories.staff.photoNeeded")}</p> : null}
                {dirty ? <p className="text-meta text-warn">{t("successStories.staff.saveFirst")}</p> : null}
                {!story.published && story.photoUrl && needsConsent && !consent ? <p className="text-meta text-muted">{t("successStories.staff.consentNeeded")}</p> : null}
                <div className="flex flex-wrap gap-3">
                  {story.published ? (
                    <Button variant="secondary" loading={visibility.isPending} onClick={() => setVisible(false)}>
                      {t("successStories.staff.hide")}
                    </Button>
                  ) : (
                    <Button loading={visibility.isPending} disabled={!canPublish || visibility.isPending} onClick={() => setVisible(true)}>
                      {t("successStories.staff.publish")}
                    </Button>
                  )}
                  {role.isMasterAdmin ? (
                    <Button variant="danger" onClick={() => setConfirmDelete(true)}>
                      {t("successStories.staff.delete")}
                    </Button>
                  ) : null}
                </div>
                {!role.isMasterAdmin ? <p className="text-meta text-muted">{t("successStories.staff.deleteMasterOnly")}</p> : null}
              </>
            )}
          </Card>
        </div>

        <aside className="grid gap-3 lg:sticky lg:top-6">
          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-card-title font-bold">{t("successStories.staff.preview")}</h2>
              <SegmentedControl
                options={[
                  { value: "bn", label: t("successStories.staff.bangla") },
                  { value: "en", label: t("successStories.staff.english") },
                ]}
                value={previewLocale}
                onChange={(next) => setPreviewLocale(next === "en" ? "en" : "bn")}
                ariaLabel={t("successStories.staff.previewLanguage")}
              />
            </div>
            <div className="rounded-card bg-band p-4" inert>
              <div lang={previewLocale}>
                <StoryCard story={preview} photoSrc={story?.photoUrl ? photoSrc : null} textLocale={previewLocale} />
              </div>
            </div>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("successStories.staff.deleteTitle")}
        body={t("successStories.staff.deleteBody", { name: story ? storyText(story, "name", locale) : "" })}
        confirmLabel={t("successStories.staff.delete")}
        tone="danger"
        onConfirm={async () => {
          if (!id) return;
          try {
            await remove.mutateAsync(id);
            loadedFor.current = null;
            toast({ title: t("successStories.staff.deleted"), tone: "ok" });
            router.replace("/staff/success-stories");
          } catch {
            toast({ title: t("staffAdmin.errors.generic"), tone: "danger" });
          }
        }}
      />
    </div>
  );
}
