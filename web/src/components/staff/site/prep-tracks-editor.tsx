"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Maximize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { coursesEnabled } from "@/lib/config";
import { ApiError } from "@/lib/api/errors";
import { useLocale, type Locale } from "@/i18n/locale-context";
import bnLanding from "@/i18n/messages/bn/landing";
import enLanding from "@/i18n/messages/en/landing";
import { pickTitle } from "@/lib/format";
import { useUnsavedChangesGuard } from "@/lib/hooks/use-unsaved-changes-guard";
import { useCategoryTree, type CategoryTreeNode } from "@/lib/api/exam/staff-catalog";
import { treeRows } from "@/lib/api/lms/category-tree";
import { useStaffCategories } from "@/lib/api/lms/staff";
import {
  PREP_TRACK_ICONS,
  useResetPrepTracks,
  useSavePrepTracks,
  useStaffPrepTracks,
  type PrepTrack,
  type PrepTrackIcon,
  type PrepTracks,
} from "@/lib/api/content/prep-tracks";
import { PrepTracksView, TRACK_ICONS } from "@/components/student/landing/tracks";

type Translate = ReturnType<typeof useLocale>["t"];

/** Errors by field, keyed the way the API names them (for example `tracks[0].shortEn`). */
type Errors = Record<string, string>;

type PointsKey = "bulletsEn" | "bulletsBn";

const MAX_TRACKS = 4;
const MAX_POINTS = 8;

const LIMITS = {
  sectionTitle: 120,
  sectionSubtitle: 200,
  shortName: 40,
  tagLine: 80,
  trackTitle: 120,
  leadText: 300,
  point: 160,
} as const;

/** The message key for each icon's name, for its button label. */
const ICON_LABEL: Record<PrepTrackIcon, string> = {
  gavel: "gavel",
  scale: "scale",
  landmark: "landmark",
  "book-open": "bookOpen",
  "graduation-cap": "graduationCap",
  briefcase: "briefcase",
  "file-text": "fileText",
  "shield-check": "shieldCheck",
};

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

type TrackText = { short: string; tag: string; title: string; lead: string; points: string[] };

/** Today's built-in text for one of the two tracks, in one language. */
function gavelText(copy: typeof enLanding): TrackText {
  return {
    short: copy.trackBjsShort,
    tag: copy.trackBjsTag,
    title: copy.trackBjsTitle,
    lead: copy.trackBjsLead,
    points: [copy.trackBjs1, copy.trackBjs2, copy.trackBjs3, copy.trackBjs4, copy.trackBjs5],
  };
}

function scaleText(copy: typeof enLanding): TrackText {
  return {
    short: copy.trackBarShort,
    tag: copy.trackBarTag,
    title: copy.trackBarTitle,
    lead: copy.trackBarLead,
    points: [copy.trackBar1, copy.trackBar2, copy.trackBar3, copy.trackBar4, copy.trackBar5],
  };
}

function builtInTrack(icon: PrepTrackIcon, en: TrackText, bn: TrackText): PrepTrack {
  return {
    id: crypto.randomUUID(),
    icon,
    shortEn: en.short,
    shortBn: bn.short,
    tagEn: en.tag,
    tagBn: bn.tag,
    titleEn: en.title,
    titleBn: bn.title,
    leadEn: en.lead,
    leadBn: bn.lead,
    bulletsEn: en.points,
    bulletsBn: bn.points,
    examLink: { show: true, categoryId: null, type: null },
    courseLink: { show: true, categoryId: null },
    packagesLink: { show: true },
  };
}

/** The section as it reads before anyone saves: today's two tracks in both languages. */
function builtInDraft(): PrepTracks {
  return {
    titleEn: enLanding.tracksTitle,
    titleBn: bnLanding.tracksTitle,
    subtitleEn: enLanding.tracksSubtitle,
    subtitleBn: bnLanding.tracksSubtitle,
    tracks: [
      builtInTrack("gavel", gavelText(enLanding), gavelText(bnLanding)),
      builtInTrack("scale", scaleText(enLanding), scaleText(bnLanding)),
    ],
  };
}

/** A new, empty track with every link shown. */
function newTrack(): PrepTrack {
  return {
    id: crypto.randomUUID(),
    icon: "gavel",
    shortEn: "",
    shortBn: "",
    tagEn: "",
    tagBn: "",
    titleEn: "",
    titleBn: "",
    leadEn: "",
    leadBn: "",
    bulletsEn: [],
    bulletsBn: [],
    examLink: { show: true, categoryId: null, type: null },
    courseLink: { show: true, categoryId: null },
    packagesLink: { show: true },
  };
}

function cloneTracks(value: PrepTracks): PrepTracks {
  return JSON.parse(JSON.stringify(value)) as PrepTracks;
}

/** Checks the draft the way the API does (section C2), so most refusals are caught before a save. */
function checkDraft(draft: PrepTracks, t: Translate): Errors {
  const errors: Errors = {};
  const text = (key: string, value: string, max: number, required: boolean) => {
    const trimmed = value.trim();
    if (trimmed === "") {
      if (required) errors[key] = t("prepTracks.error.required");
      return;
    }
    if (trimmed.length > max) errors[key] = t("prepTracks.error.max", { max });
  };
  text("titleEn", draft.titleEn, LIMITS.sectionTitle, true);
  text("titleBn", draft.titleBn, LIMITS.sectionTitle, true);
  text("subtitleEn", draft.subtitleEn, LIMITS.sectionSubtitle, false);
  text("subtitleBn", draft.subtitleBn, LIMITS.sectionSubtitle, false);
  if (draft.tracks.length < 1 || draft.tracks.length > MAX_TRACKS) errors.tracks = t("prepTracks.error.tracks");
  draft.tracks.forEach((track, index) => {
    const at = `tracks[${index}]`;
    text(`${at}.shortEn`, track.shortEn, LIMITS.shortName, true);
    text(`${at}.shortBn`, track.shortBn, LIMITS.shortName, true);
    text(`${at}.tagEn`, track.tagEn, LIMITS.tagLine, false);
    text(`${at}.tagBn`, track.tagBn, LIMITS.tagLine, false);
    text(`${at}.titleEn`, track.titleEn, LIMITS.trackTitle, true);
    text(`${at}.titleBn`, track.titleBn, LIMITS.trackTitle, true);
    text(`${at}.leadEn`, track.leadEn, LIMITS.leadText, false);
    text(`${at}.leadBn`, track.leadBn, LIMITS.leadText, false);
    for (const key of ["bulletsEn", "bulletsBn"] as const) {
      const points = track[key];
      if (points.length > MAX_POINTS) errors[`${at}.${key}`] = t("prepTracks.pointsLimit");
      points.forEach((point, pointIndex) => text(`${at}.${key}[${pointIndex}]`, point, LIMITS.point, true));
    }
  });
  return errors;
}

/** The exam select's value: "" for all exams, or "MCQ:id" / "WRITTEN:id". */
function parseExamValue(value: string): { categoryId: string | null; type: "MCQ" | "WRITTEN" | null } {
  const [type, id] = value.split(":");
  if (!id) return { categoryId: null, type: null };
  return { categoryId: id, type: type === "WRITTEN" ? "WRITTEN" : "MCQ" };
}

function flattenExams(nodes: CategoryTreeNode[]): CategoryTreeNode[] {
  return nodes.flatMap((node) => [node, ...flattenExams(node.children)]);
}

const PREVIEW_KEY = "staff.prep-tracks.preview";

function readPreviewShown(): boolean {
  try {
    return window.localStorage.getItem(PREVIEW_KEY) !== "0";
  } catch {
    return true;
  }
}

/**
 * The homepage section as a visitor sees it. The section lays out by the browser's width, so in a narrow column it would show its
 * phone layout; this renders it at a real desktop width and scales it down to fit the column, so the preview is the true picture.
 */
function ScaledPreview({ data, locale, designWidth, maxScale = 1 }: { data: PrepTracks; locale: Locale; designWidth: number; maxScale?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const outerEl = outer.current;
    const innerEl = inner.current;
    if (!outerEl || !innerEl) return;
    const measure = () => {
      setScale(Math.min(maxScale, outerEl.clientWidth / designWidth));
      setHeight(innerEl.offsetHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(outerEl);
    observer.observe(innerEl);
    return () => observer.disconnect();
  }, [designWidth, maxScale]);
  return (
    <div ref={outer} className="w-full min-w-0 overflow-hidden" style={{ height: height * scale }}>
      {/* The preview only shows the section: its links and tabs do not take the admin away from the form. */}
      <div ref={inner} inert style={{ width: designWidth, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <PrepTracksView data={data} locale={locale} />
      </div>
    </div>
  );
}

/**
 * The editor's body. It is mounted again (with a new key) after a reset, so the form starts from the new saved text. A save
 * replaces the saved text in the query cache, which becomes the baseline that "Discard Changes" returns to.
 */
function PrepTracksForm({ saved, onReset }: { saved: PrepTracks | null; onReset: () => void }) {
  const { t, locale } = useLocale();
  const { toast } = useToast();
  const save = useSavePrepTracks();
  const reset = useResetPrepTracks();
  const exams = useCategoryTree();
  const courses = useStaffCategories();
  const baseline = useMemo(() => (saved ? cloneTracks(saved) : builtInDraft()), [saved]);
  const [draft, setDraft] = useState<PrepTracks>(() => cloneTracks(baseline));
  const [errors, setErrors] = useState<Errors>({});
  const [previewLocale, setPreviewLocale] = useState<Locale>("en");
  const [showPreview, setShowPreview] = useState(readPreviewShown);
  const [fullPreview, setFullPreview] = useState(false);
  const togglePreview = () => {
    setShowPreview((shown) => {
      try {
        window.localStorage.setItem(PREVIEW_KEY, shown ? "0" : "1");
      } catch {
        /* storage blocked: the choice only lasts for this visit */
      }
      return !shown;
    });
  };
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  useUnsavedChangesGuard(dirty);

  const examOptions = useMemo(
    () =>
      flattenExams(exams.data ?? []).flatMap((node) => [
        { value: `MCQ:${node.id}`, label: `${t("prepTracks.examMcq")} · ${pickTitle(node, locale)}` },
        { value: `WRITTEN:${node.id}`, label: `${t("prepTracks.examWritten")} · ${pickTitle(node, locale)}` },
      ]),
    [exams.data, locale, t],
  );
  const courseOptions = useMemo(
    () =>
      treeRows(courses.data ?? []).map(({ category, depth }) => ({
        id: category.id,
        label: `${"— ".repeat(depth)}${pickTitle(category, locale)}`,
      })),
    [courses.data, locale],
  );

  const patchDraft = (patch: Partial<PrepTracks>) => setDraft((current) => ({ ...current, ...patch }));

  const patchTrack = (index: number, patch: Partial<PrepTrack>) =>
    setDraft((current) => ({
      ...current,
      tracks: current.tracks.map((track, i) => (i === index ? { ...track, ...patch } : track)),
    }));

  const moveTrack = (index: number, delta: number) =>
    setDraft((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.tracks.length) return current;
      const tracks = [...current.tracks];
      [tracks[index], tracks[target]] = [tracks[target], tracks[index]];
      return { ...current, tracks };
    });

  const removeTrack = (index: number) =>
    setDraft((current) => ({ ...current, tracks: current.tracks.filter((_, i) => i !== index) }));

  const addTrack = () =>
    setDraft((current) =>
      current.tracks.length >= MAX_TRACKS ? current : { ...current, tracks: [...current.tracks, newTrack()] },
    );

  const editPoints = (index: number, key: PointsKey, update: (points: string[]) => string[]) =>
    setDraft((current) => ({
      ...current,
      tracks: current.tracks.map((track, i) => (i === index ? { ...track, [key]: update(track[key]) } : track)),
    }));

  const movePoint = (index: number, key: PointsKey, position: number, delta: number) =>
    editPoints(index, key, (points) => {
      const target = position + delta;
      if (target < 0 || target >= points.length) return points;
      const next = [...points];
      [next[position], next[target]] = [next[target], next[position]];
      return next;
    });

  const submit = () => {
    const found = checkDraft(draft, t);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast({ title: t("prepTracks.fixFields"), tone: "danger" });
      return;
    }
    save.mutate(draft, {
      onSuccess: (result) => {
        setDraft(cloneTracks(result));
        setErrors({});
        toast({ title: t("prepTracks.saved"), tone: "ok" });
      },
      onError: (failure) => {
        if (failure instanceof ApiError && failure.fieldErrors && failure.fieldErrors.length > 0) {
          setErrors(Object.fromEntries(failure.fieldErrors.map((item) => [item.field, item.message])));
          toast({ title: t("prepTracks.fixFields"), tone: "danger" });
          return;
        }
        toast({ title: t("staffAdmin.errors.generic"), tone: "danger" });
      },
    });
  };

  const discard = () => {
    setDraft(cloneTracks(baseline));
    setErrors({});
  };

  const renderPoints = (index: number, track: PrepTrack, key: PointsKey, label: string) => (
    <div className="grid gap-2">
      <p className="text-label font-bold">{label}</p>
      {track[key].map((point, position) => {
        const error = errors[`tracks[${index}].${key}[${position}]`];
        return (
          <div key={position} className="grid gap-1">
            <div className="flex items-center gap-1">
              <TextInput
                aria-label={`${label} ${position + 1}`}
                value={point}
                invalid={Boolean(error)}
                onChange={(event) =>
                  editPoints(index, key, (points) => points.map((value, i) => (i === position ? event.target.value : value)))
                }
                className="min-w-0 flex-1"
              />
              <IconButton
                label={t("prepTracks.moveUp")}
                icon={<ArrowUp className="size-4" />}
                disabled={position === 0}
                onClick={() => movePoint(index, key, position, -1)}
              />
              <IconButton
                label={t("prepTracks.moveDown")}
                icon={<ArrowDown className="size-4" />}
                disabled={position === track[key].length - 1}
                onClick={() => movePoint(index, key, position, 1)}
              />
              <IconButton
                label={t("prepTracks.removePoint")}
                icon={<X className="size-4" />}
                onClick={() => editPoints(index, key, (points) => points.filter((_, i) => i !== position))}
              />
            </div>
            {error ? <p className="text-meta text-danger">{error}</p> : null}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          disabled={track[key].length >= MAX_POINTS}
          onClick={() => editPoints(index, key, (points) => (points.length >= MAX_POINTS ? points : [...points, ""]))}
        >
          {t("prepTracks.addPoint")}
        </Button>
        <span className="text-meta text-muted">{t("prepTracks.pointsLimit")}</span>
      </div>
    </div>
  );

  const renderTrack = (track: PrepTrack, index: number) => {
    const at = `tracks[${index}]`;
    const examValue = track.examLink.categoryId && track.examLink.type ? `${track.examLink.type}:${track.examLink.categoryId}` : "";
    return (
      <Card key={track.id} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-card-title font-bold">{t("prepTracks.trackNumber", { n: index + 1 })}</h3>
          <div className="flex items-center gap-1">
            <IconButton
              label={t("prepTracks.moveUp")}
              icon={<ArrowUp className="size-4" />}
              disabled={index === 0}
              onClick={() => moveTrack(index, -1)}
            />
            <IconButton
              label={t("prepTracks.moveDown")}
              icon={<ArrowDown className="size-4" />}
              disabled={index === draft.tracks.length - 1}
              onClick={() => moveTrack(index, 1)}
            />
            <Button variant="danger" disabled={draft.tracks.length === 1} onClick={() => setPendingDelete(index)}>
              {t("prepTracks.deleteTrack")}
            </Button>
          </div>
        </div>

        <div role="group" aria-label={t("prepTracks.icon")} className="flex flex-wrap gap-2">
          {PREP_TRACK_ICONS.map((name) => {
            const Icon = TRACK_ICONS[name];
            const on = track.icon === name;
            const label = t(`prepTracks.icons.${ICON_LABEL[name]}`);
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                aria-label={label}
                title={label}
                onClick={() => patchTrack(index, { icon: name })}
                className={cn(
                  "inline-flex size-11 items-center justify-center rounded-control border fx-transition",
                  FOCUS,
                  on ? "border-accent bg-accent text-on-accent" : "border-border-control bg-card text-text hover:border-accent",
                )}
              >
                <Icon aria-hidden="true" className="size-5" />
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={`${t("prepTracks.shortName")} (${t("prepTracks.english")})`} error={errors[`${at}.shortEn`]}>
            <TextInput value={track.shortEn} onChange={(event) => patchTrack(index, { shortEn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.shortName")} (${t("prepTracks.bangla")})`} error={errors[`${at}.shortBn`]}>
            <TextInput value={track.shortBn} onChange={(event) => patchTrack(index, { shortBn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.tagLine")} (${t("prepTracks.english")})`} error={errors[`${at}.tagEn`]}>
            <TextInput value={track.tagEn} onChange={(event) => patchTrack(index, { tagEn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.tagLine")} (${t("prepTracks.bangla")})`} error={errors[`${at}.tagBn`]}>
            <TextInput value={track.tagBn} onChange={(event) => patchTrack(index, { tagBn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.trackTitle")} (${t("prepTracks.english")})`} error={errors[`${at}.titleEn`]}>
            <TextInput value={track.titleEn} onChange={(event) => patchTrack(index, { titleEn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.trackTitle")} (${t("prepTracks.bangla")})`} error={errors[`${at}.titleBn`]}>
            <TextInput value={track.titleBn} onChange={(event) => patchTrack(index, { titleBn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.leadText")} (${t("prepTracks.english")})`} error={errors[`${at}.leadEn`]}>
            <Textarea rows={3} value={track.leadEn} onChange={(event) => patchTrack(index, { leadEn: event.target.value })} />
          </Field>
          <Field label={`${t("prepTracks.leadText")} (${t("prepTracks.bangla")})`} error={errors[`${at}.leadBn`]}>
            <Textarea rows={3} value={track.leadBn} onChange={(event) => patchTrack(index, { leadBn: event.target.value })} />
          </Field>
        </div>

        {/* The two languages sit side by side only when the editor has the whole width; beside the preview each needs a full row. */}
        <div className={cn("grid gap-6", !showPreview && "xl:grid-cols-2")}>
          {renderPoints(index, track, "bulletsEn", `${t("prepTracks.points")} (${t("prepTracks.english")})`)}
          {renderPoints(index, track, "bulletsBn", `${t("prepTracks.points")} (${t("prepTracks.bangla")})`)}
        </div>

        <div className="grid gap-3 border-t border-border pt-4">
          <div className="grid gap-2">
            <Switch
              id={`${track.id}-exam-link`}
              checked={track.examLink.show}
              onCheckedChange={(show) => patchTrack(index, { examLink: { ...track.examLink, show } })}
              label={t("prepTracks.linkExams")}
              showLabel
            />
            {track.examLink.show ? (
              <Select
                aria-label={t("prepTracks.linkExams")}
                value={examValue}
                onChange={(event) => patchTrack(index, { examLink: { show: true, ...parseExamValue(event.target.value) } })}
              >
                <option value="">{t("prepTracks.allExams")}</option>
                {examOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            ) : null}
          </div>

          {coursesEnabled ? (
            <div className="grid gap-2">
              <Switch
                id={`${track.id}-course-link`}
                checked={track.courseLink.show}
                onCheckedChange={(show) => patchTrack(index, { courseLink: { ...track.courseLink, show } })}
                label={t("prepTracks.linkCourses")}
                showLabel
              />
              {track.courseLink.show ? (
                <Select
                  aria-label={t("prepTracks.linkCourses")}
                  value={track.courseLink.categoryId ?? ""}
                  onChange={(event) =>
                    patchTrack(index, {
                      courseLink: { show: true, categoryId: event.target.value === "" ? null : event.target.value },
                    })
                  }
                >
                  <option value="">{t("prepTracks.allCourses")}</option>
                  {courseOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              ) : null}
            </div>
          ) : null}

          <Switch
            id={`${track.id}-packages-link`}
            checked={track.packagesLink.show}
            onCheckedChange={(show) => patchTrack(index, { packagesLink: { show } })}
            label={t("prepTracks.linkPackages")}
            showLabel
          />
        </div>
      </Card>
    );
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-meta text-muted">{t("prepTracks.intro")}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setFullPreview(true)}>
            <Maximize2 aria-hidden="true" className="size-4" />
            {t("prepTracks.fullPreview")}
          </Button>
          <Button variant="secondary" onClick={togglePreview} aria-pressed={!showPreview}>
            {showPreview ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
            {showPreview ? t("prepTracks.hidePreview") : t("prepTracks.showPreview")}
          </Button>
        </div>
      </div>
      <div className={cn("grid gap-6 lg:items-start", showPreview && "lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]")}>
        <div className="grid min-w-0 gap-5">
          <Card className="grid gap-4 sm:grid-cols-2">
            <Field label={`${t("prepTracks.sectionTitle")} (${t("prepTracks.english")})`} error={errors.titleEn}>
              <TextInput value={draft.titleEn} onChange={(event) => patchDraft({ titleEn: event.target.value })} />
            </Field>
            <Field label={`${t("prepTracks.sectionTitle")} (${t("prepTracks.bangla")})`} error={errors.titleBn}>
              <TextInput value={draft.titleBn} onChange={(event) => patchDraft({ titleBn: event.target.value })} />
            </Field>
            <Field label={`${t("prepTracks.sectionSubtitle")} (${t("prepTracks.english")})`} error={errors.subtitleEn}>
              <TextInput value={draft.subtitleEn} onChange={(event) => patchDraft({ subtitleEn: event.target.value })} />
            </Field>
            <Field label={`${t("prepTracks.sectionSubtitle")} (${t("prepTracks.bangla")})`} error={errors.subtitleBn}>
              <TextInput value={draft.subtitleBn} onChange={(event) => patchDraft({ subtitleBn: event.target.value })} />
            </Field>
          </Card>

          {draft.tracks.map((track, index) => renderTrack(track, index))}

          {errors.tracks ? <p className="text-meta text-danger">{errors.tracks}</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" disabled={draft.tracks.length >= MAX_TRACKS} onClick={addTrack}>
              {t("prepTracks.addTrack")}
            </Button>
            <span className="text-meta text-muted">{t("prepTracks.trackLimit")}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <Button loading={save.isPending} disabled={!dirty || save.isPending} onClick={submit}>
              {t("prepTracks.save")}
            </Button>
            <Button variant="ghost" disabled={!dirty || save.isPending} onClick={discard}>
              {t("prepTracks.discard")}
            </Button>
            <Button variant="danger" onClick={() => setConfirmRestore(true)}>
              {t("prepTracks.restore")}
            </Button>
          </div>
        </div>

        {showPreview ? (
        <aside className="grid gap-3 lg:sticky lg:top-6">
          <Card className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-card-title font-bold">{t("prepTracks.preview")}</h2>
              <SegmentedControl
                options={[
                  { value: "en", label: t("prepTracks.english") },
                  { value: "bn", label: t("prepTracks.bangla") },
                ]}
                value={previewLocale}
                onChange={(next) => setPreviewLocale(next === "bn" ? "bn" : "en")}
                ariaLabel={t("prepTracks.previewLanguage")}
              />
            </div>
            <ScaledPreview data={draft} locale={previewLocale} designWidth={860} />
          </Card>
        </aside>
        ) : null}
      </div>

      <Dialog
        open={fullPreview}
        onOpenChange={setFullPreview}
        title={t("prepTracks.fullPreview")}
        className="sm:m-0! sm:h-[100dvh]! sm:max-h-[100dvh]! sm:max-w-none sm:rounded-none"
      >
        <div className="grid gap-4">
          <SegmentedControl
            options={[
              { value: "en", label: t("prepTracks.english") },
              { value: "bn", label: t("prepTracks.bangla") },
            ]}
            value={previewLocale}
            onChange={(next) => setPreviewLocale(next === "bn" ? "bn" : "en")}
            ariaLabel={t("prepTracks.previewLanguage")}
          />
          <ScaledPreview data={draft} locale={previewLocale} designWidth={1200} maxScale={1.6} />
        </div>
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title={t("prepTracks.deleteTitle")}
        body={t("prepTracks.deleteBody")}
        confirmLabel={t("prepTracks.deleteTrack")}
        tone="danger"
        onConfirm={async () => {
          if (pendingDelete !== null) removeTrack(pendingDelete);
          setPendingDelete(null);
        }}
      />

      <ConfirmDialog
        open={confirmRestore}
        onOpenChange={setConfirmRestore}
        title={t("prepTracks.restoreTitle")}
        body={t("prepTracks.restoreBody")}
        confirmLabel={t("prepTracks.restore")}
        tone="danger"
        onConfirm={async () => {
          try {
            await reset.mutateAsync();
            toast({ title: t("prepTracks.restored"), tone: "ok" });
            onReset();
          } catch {
            toast({ title: t("staffAdmin.errors.generic"), tone: "danger" });
          }
        }}
      />
    </div>
  );
}

/** The staff page for the homepage's preparation tracks: the form on the left, a live preview on the right from `lg`. */
export function PrepTracksEditor() {
  const { t } = useLocale();
  const query = useStaffPrepTracks();
  const [formKey, setFormKey] = useState(0);

  return (
    <div className="grid gap-5">
      <PageHeader
        title={t("prepTracks.title")}
        breadcrumbs={[{ label: t("common.nav.home"), href: "/staff" }, { label: t("prepTracks.title") }]}
      />
      {query.isPending ? (
        <Skeleton variant="rows" count={4} />
      ) : query.isError ? (
        <p className="text-body text-danger">{t("staffAdmin.errors.generic")}</p>
      ) : (
        <PrepTracksForm key={formKey} saved={query.data ?? null} onReset={() => setFormKey((key) => key + 1)} />
      )}
    </div>
  );
}
