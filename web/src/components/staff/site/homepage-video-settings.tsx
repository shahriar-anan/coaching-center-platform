"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { TextInput } from "@/components/ui/text-input";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/errors";
import {
  MAX_HOMEPAGE_VIDEOS,
  useAddHomepageVideo,
  useRemoveHomepageVideo,
  useReorderHomepageVideos,
  useStaffHomepageVideo,
} from "@/lib/api/site/homepage-video";
import { useLocale } from "@/i18n/locale-context";

const REASONS = ["NOT_A_LINK", "NOT_FOUND", "EMBED_OFF", "UNAVAILABLE"];

/**
 * The Master Admin's homepage videos: the list in show order (thumbnail and title, with move up, move down and remove after a
 * confirm), or a line saying the next exam shows; and a YouTube link field to add one more, up to eight.
 */
export function HomepageVideoSettings() {
  const { t } = useLocale();
  const { toast } = useToast();
  const current = useStaffHomepageVideo();
  const addVideo = useAddHomepageVideo();
  const reorder = useReorderHomepageVideos();
  const removeVideo = useRemoveHomepageVideo();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [removing, setRemoving] = useState<string | null>(null);
  const videos = current.data?.videos ?? [];
  const full = videos.length >= MAX_HOMEPAGE_VIDEOS;

  const move = (index: number, by: number) => {
    const ids = videos.map((video) => video.videoId);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + by, 0, moved);
    reorder.mutate(ids);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    addVideo.mutate(url.trim(), {
      onSuccess: () => {
        setUrl("");
        toast({ title: t("staffAdmin.homepageVideo.saved"), tone: "ok" });
      },
      onError: (failure) => {
        const reason = failure instanceof ApiError && failure.code === "INVALID_YOUTUBE_URL" ? failure.message : "";
        setError(
          REASONS.includes(reason)
            ? t(`staffAdmin.homepageVideo.reason.${reason}`)
            : failure instanceof ApiError && failure.message === "TOO_MANY"
              ? t("staffAdmin.homepageVideo.full")
              : t("staffAdmin.errors.generic"),
        );
      },
    });
  };

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader
        title={t("staffAdmin.homepageVideo.title")}
        breadcrumbs={[{ label: t("common.nav.home"), href: "/staff" }, { label: t("staffAdmin.homepageVideo.title") }]}
      />
      <p className="text-meta text-muted">{t("staffAdmin.homepageVideo.intro")}</p>

      <Card>
        <h2 className="text-card-title font-bold">{t("staffAdmin.homepageVideo.current")}</h2>
        {current.isPending ? (
          <div className="mt-3">
            <Skeleton variant="rows" count={1} />
          </div>
        ) : videos.length > 0 ? (
          <ol className="mt-3 grid gap-3">
            {videos.map((video, index) => (
              <li key={video.videoId} className="flex flex-wrap items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, not a local image */}
                <img
                  src={`https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`}
                  alt=""
                  className="aspect-video w-40 rounded-control border border-border object-cover"
                />
                <p className="min-w-0 flex-1 font-bold">{video.title || video.videoId}</p>
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    aria-label={t("staffAdmin.homepageVideo.moveUp")}
                    disabled={index === 0 || reorder.isPending}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp aria-hidden="true" className="size-4" />
                  </Button>
                  <Button
                    variant="secondary"
                    aria-label={t("staffAdmin.homepageVideo.moveDown")}
                    disabled={index === videos.length - 1 || reorder.isPending}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown aria-hidden="true" className="size-4" />
                  </Button>
                  <Button variant="danger" onClick={() => setRemoving(video.videoId)}>
                    {t("staffAdmin.homepageVideo.remove")}
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-body text-muted">{t("staffAdmin.homepageVideo.none")}</p>
        )}
      </Card>

      <Card>
        <form onSubmit={submit} className="grid gap-4">
          <Field label={t("staffAdmin.homepageVideo.linkLabel")} hint={t("staffAdmin.homepageVideo.linkHint")} error={error}>
            <TextInput
              type="url"
              inputMode="url"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              invalid={Boolean(error)}
            />
          </Field>
          <div>
            <Button type="submit" loading={addVideo.isPending} disabled={url.trim() === "" || full}>
              {t("staffAdmin.homepageVideo.save")}
            </Button>
          </div>
        </form>
      </Card>

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t("staffAdmin.homepageVideo.remove")}
        body={t("staffAdmin.homepageVideo.removeConfirm")}
        confirmLabel={t("staffAdmin.homepageVideo.remove")}
        tone="danger"
        onConfirm={async () => {
          if (removing) await removeVideo.mutateAsync(removing);
          toast({ title: t("staffAdmin.homepageVideo.removed"), tone: "ok" });
        }}
      />
    </div>
  );
}
