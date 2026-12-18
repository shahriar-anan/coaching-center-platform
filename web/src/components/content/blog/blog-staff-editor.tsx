"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/i18n/locale-context";
import { useErrorText } from "@/components/lms/shared/lms-common";
import { apiRequest } from "@/lib/api/client";
import { useRole } from "@/lib/auth/guards";
import {
  loadStaffCover,
  useBlogCover,
  useBlogPostAction,
  useDeleteBlogPost,
  useSaveBlogCategory,
  useSaveBlogPost,
  useStaffBlogCategories,
  useStaffBlogPost,
  categoryName,
  type BlogKind,
  type BlogLanguage,
  type BlogPostInput,
  type StaffBlogPost,
} from "@/lib/api/content/blog";
import { useUnsavedWarning } from "@/components/staff/catalog/use-unsaved-warning";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Pill } from "@/components/ui/pill";
import { Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/error-state";
import { TextInput } from "@/components/ui/text-input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { youtubeThumb } from "@/components/content/blog/blog-links";
import { InlineCreate } from "@/components/content/inline-create";

const LIST = "/staff/blog";

type Form = { language: BlogLanguage; title: string; summary: string; writerName: string; body: string; youtubeUrl: string; categoryId: string };

function formOf(post: StaffBlogPost): Form {
  return {
    language: post.language,
    title: post.title,
    summary: post.summary ?? "",
    writerName: post.writerName ?? "",
    body: post.body ?? "",
    youtubeUrl: post.youtubeId ? `https://www.youtube.com/watch?v=${post.youtubeId}` : "",
    categoryId: post.categoryId ?? "",
  };
}

const EMPTY: Form = { language: "BN", title: "", summary: "", writerName: "", body: "", youtubeUrl: "", categoryId: "" };

/** The editor for a new post (`?kind=`) or an existing one (`id`). An article has a main content and a cover; a video has a link. */
export function BlogStaffEditor({ id, kindParam }: { id?: string; kindParam?: string }) {
  const post = useStaffBlogPost(id);
  if (id && post.isPending) return <Skeleton variant="card" count={2} />;
  if (id && post.isError) return <ErrorState error={post.error} onRetry={() => void post.refetch()} />;
  const kind: BlogKind = post.data ? post.data.kind : kindParam === "VIDEO" ? "VIDEO" : "ARTICLE";
  return <Editor key={post.data?.id ?? "new"} current={post.data} kind={kind} />;
}

function Editor({ current, kind }: { current?: StaffBlogPost; kind: BlogKind }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { toast } = useToast();
  const categories = useStaffBlogCategories();
  const saveCategory = useSaveBlogCategory();
  const errorText = useErrorText();
  const role = useRole();
  const isMaster = role.isMasterAdmin;
  const save = useSaveBlogPost();
  const action = useBlogPostAction();
  const remove = useDeleteBlogPost();
  const cover = useBlogCover();
  const initial = current ? formOf(current) : EMPTY;
  const [form, setForm] = useState<Form>(initial);
  const [baseline, setBaseline] = useState<Form>(initial);
  const [status, setStatus] = useState<StaffBlogPost | null>(current ?? null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);
  useUnsavedWarning(dirty);

  const isArticle = kind === "ARTICLE";
  const set = (patch: Partial<Form>) => setForm((state) => ({ ...state, ...patch }));
  const editingPost = status ?? current ?? null;

  function input(): BlogPostInput {
    return {
      kind,
      language: form.language,
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      writerName: isArticle ? form.writerName.trim() || null : null,
      body: isArticle ? form.body : null,
      youtubeUrl: isArticle ? null : form.youtubeUrl.trim() || null,
      categoryId: form.categoryId || null,
    };
  }

  function clientProblem(): string | null {
    if (!form.title.trim()) return t("courses.errors.titleRequired");
    if (isArticle && !hasText(form.body)) return t("blog.staff.bodyRequired");
    if (!isArticle && !form.youtubeUrl.trim()) return t("blog.staff.youtubeRequired");
    return null;
  }

  /** Saves the texts. A new post is created and the page moves to its address. Returns the saved post, or null. */
  async function onSave(): Promise<StaffBlogPost | null> {
    setError(null);
    const problem = clientProblem();
    if (problem) {
      setError(problem);
      return null;
    }
    try {
      const saved = await save.mutateAsync({ ...input(), id: editingPost?.id });
      setStatus(saved);
      const next = formOf(saved);
      setForm(next);
      setBaseline(next);
      toast({ title: t("blog.staff.saved"), tone: "ok" });
      if (!editingPost) router.replace(`${LIST}/${saved.id}`);
      return saved;
    } catch (failure) {
      setError(errorText(failure));
      return null;
    }
  }

  /** A publish, hide or pin: unsaved texts are saved first, so the page shows what the visitor will see. */
  async function run(op: "publish" | "hide" | "pin" | "unpin") {
    setError(null);
    let target = editingPost;
    if (dirty || !target) {
      target = await onSave();
      if (!target) return;
    }
    try {
      await action.mutateAsync({ id: target.id, action: op });
      const fresh = await refreshed(target.id);
      setStatus(fresh);
      toast({
        title: t(op === "publish" ? "blog.staff.published" : op === "hide" ? "blog.staff.hidden" : "blog.staff.pinSaved"),
        tone: "ok",
      });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  function refreshed(postId: string): Promise<StaffBlogPost> {
    return apiRequest<StaffBlogPost>(`/api/v1/staff/blog/posts/${postId}`);
  }

  async function onCover(file: File | null) {
    if (!editingPost) {
      setError(t("blog.staff.coverNeedsSave"));
      return;
    }
    setError(null);
    try {
      const saved = await cover.mutateAsync({ id: editingPost.id, file });
      setStatus(saved);
      toast({ title: t("blog.staff.coverSaved"), tone: "ok" });
    } catch (failure) {
      setError(errorText(failure));
    }
  }

  async function onDelete() {
    if (!editingPost) return;
    try {
      await remove.mutateAsync(editingPost.id);
      toast({ title: t("blog.staff.deleted"), tone: "ok" });
      router.replace(LIST);
    } catch (failure) {
      setError(errorText(failure));
      setConfirmDelete(false);
    }
  }

  const busy = save.isPending || action.isPending || cover.isPending;
  const published = editingPost?.status === "PUBLISHED";
  const hidden = editingPost?.status === "HIDDEN";
  const title = editingPost
    ? isArticle
      ? t("blog.staff.editArticleTitle")
      : t("blog.staff.editVideoTitle")
    : isArticle
      ? t("blog.staff.newArticleTitle")
      : t("blog.staff.newVideoTitle");

  return (
    <div className="grid gap-6">
      <PageHeader
        title={title}
        breadcrumbs={[
          { label: t("common.nav.dashboard"), href: "/staff" },
          { label: t("blog.staff.title"), href: LIST },
          { label: title },
        ]}
        actions={
          editingPost ? (
            <Pill tone={published ? "ok" : hidden ? "warn" : "muted"}>
              {published ? t("blog.staff.statusPublished") : hidden ? t("blog.staff.statusHidden") : t("blog.staff.statusDraft")}
            </Pill>
          ) : null
        }
      />

      {error ? <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 p-4 text-meta text-text">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="grid gap-5 rounded-card border border-border bg-card p-5 md:p-6">
          <Field label={t("blog.staff.fieldLanguage")} hint={t("blog.staff.languageHelp")} required>
            <SegmentedControl
              ariaLabel={t("blog.staff.fieldLanguage")}
              value={form.language}
              onChange={(value) => set({ language: value as BlogLanguage })}
              options={[
                { value: "EN", label: t("blog.languageEn") },
                { value: "BN", label: t("blog.languageBn") },
              ]}
            />
          </Field>

          <Field label={t("blog.staff.fieldTitle")} required>
            <TextInput value={form.title} onChange={(event) => set({ title: event.target.value })} maxLength={300} />
          </Field>

          <div className="grid gap-2">
            <Field label={t("blog.staff.fieldCategory")} hint={t("blog.staff.categoryHelp")}>
              <Select value={form.categoryId} onChange={(event) => set({ categoryId: event.target.value })}>
                <option value="">{t("blog.staff.noCategory")}</option>
                {(categories.data ?? []).map((category) => (
                  <option key={category.id} value={category.id}>
                    {categoryName(category, locale)}
                  </option>
                ))}
              </Select>
            </Field>
            {isMaster ? (
              <InlineCreate
                trigger={t("blog.staff.catNew")}
                nameEnLabel={t("blog.staff.catNameEn")}
                nameBnLabel={t("blog.staff.catNameBn")}
                bnRequired={false}
                addLabel={t("blog.staff.catAddSelect")}
                cancelLabel={t("common.actions.cancel")}
                onCreate={async (nameEn, nameBn) => {
                  const created = await saveCategory.mutateAsync({ nameEn, nameBn: nameBn || null });
                  set({ categoryId: created.id });
                }}
              />
            ) : null}
          </div>

          <Field label={t("blog.staff.fieldSummary")} hint={t("blog.staff.optional")}>
            <Textarea value={form.summary} onChange={(event) => set({ summary: event.target.value })} rows={2} maxLength={600} />
          </Field>

          {isArticle ? (
            <Field label={t("blog.staff.fieldWriter")}>
              <TextInput value={form.writerName} onChange={(event) => set({ writerName: event.target.value })} maxLength={120} />
            </Field>
          ) : null}

          {isArticle ? (
            <RichTextEditor label={t("blog.staff.fieldBody")} value={form.body} onChange={(body) => set({ body })} />
          ) : (
            <Field label={t("blog.staff.fieldYoutube")} hint={t("blog.staff.youtubeHelp")} required>
              <TextInput
                value={form.youtubeUrl}
                onChange={(event) => set({ youtubeUrl: event.target.value })}
                placeholder="https://www.youtube.com/watch?v=…"
                inputMode="url"
              />
            </Field>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
            <Button onClick={() => void onSave()} loading={save.isPending} disabled={busy}>
              {t("blog.staff.save")}
            </Button>
            {editingPost && !published && isMaster ? (
              <Button variant="secondary" onClick={() => void run("publish")} disabled={busy}>
                {t("blog.staff.publish")}
              </Button>
            ) : null}
            {published && isMaster ? (
              <Button variant="secondary" onClick={() => void run("hide")} disabled={busy}>
                {t("blog.staff.hide")}
              </Button>
            ) : null}
            {published && isMaster ? (
              <Button variant="ghost" onClick={() => void run(editingPost?.pinned ? "unpin" : "pin")} disabled={busy}>
                {editingPost?.pinned ? t("blog.staff.unpin") : t("blog.staff.pin")}
              </Button>
            ) : null}
            {editingPost && isMaster ? (
              <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={busy}>
                {t("blog.staff.delete")}
              </Button>
            ) : null}
          </div>
          {!isMaster ? <p className="text-meta text-muted">{t("blog.staff.masterOnly")}</p> : null}
        </div>

        <aside className="grid content-start gap-4 rounded-card border border-border bg-card p-5">
          {isArticle ? (
            <>
              <p className="text-label font-bold text-text">{t("blog.staff.fieldCover")}</p>
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-border bg-band">
                {editingPost?.coverUrl ? (
                  <StaffCover path={editingPost.coverUrl} />
                ) : (
                  <span className="absolute inset-0 grid place-items-center p-4 text-center text-meta text-on-band/70">
                    {t("blog.staff.optional")}
                  </span>
                )}
              </div>
              <p className="text-meta text-muted">{t("blog.staff.coverHelp")}</p>
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border border-border px-4 text-label font-semibold hover:border-accent">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={!editingPost || busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    if (file) void onCover(file);
                  }}
                />
                {t("blog.staff.uploadCover")}
              </label>
              {editingPost?.coverUrl ? (
                <Button variant="ghost" size="sm" onClick={() => void onCover(null)} disabled={busy}>
                  {t("blog.staff.removeCover")}
                </Button>
              ) : null}
              {!editingPost ? <p className="text-meta text-muted">{t("blog.staff.coverNeedsSave")}</p> : null}
            </>
          ) : (
            <>
              <p className="text-label font-bold text-text">{t("blog.staff.thumbnail")}</p>
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-black">
                {editingPost?.youtubeId ? (
                  // eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail
                  <img src={youtubeThumb(editingPost.youtubeId)} alt="" className="absolute inset-0 size-full object-cover" />
                ) : null}
              </div>
            </>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("blog.staff.delete")}
        body={t("blog.staff.deleteConfirm")}
        confirmLabel={t("blog.staff.delete")}
        tone="danger"
        onConfirm={onDelete}
      />
    </div>
  );
}

/**
 * The cover as the staff sees it. The API needs the sign-in token, which an image tag cannot send, so the picture is fetched as a
 * blob and shown from an object address. It is loaded again when the cover changes (its address carries a version).
 */
function StaffCover({ path }: { path: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    loadStaffCover(path)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- an object address for a blob the API served
  return <img src={src} alt="" className="absolute inset-0 size-full object-cover" />;
}

function hasText(html: string): boolean {
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").trim().length > 0;
}
