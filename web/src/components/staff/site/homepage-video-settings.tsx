"use client";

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
import { useRemoveHomepageVideo, useSetHomepageVideo, useStaffHomepageVideo } from "@/lib/api/site/homepage-video";
import { useLocale } from "@/i18n/locale-context";

const REASONS = ["NOT_A_LINK", "NOT_FOUND", "EMBED_OFF", "UNAVAILABLE"];

/**
 * The Master Admin's homepage video: what is on the homepage now (thumbnail and title, or a line saying the photo shows), a
 * YouTube link field to set or replace it, and a button to remove it after a confirm.
 */
export function HomepageVideoSettings() {
  const { t } = useLocale();
  const { toast } = useToast();
  const current = useStaffHomepageVideo();
  const setVideo = useSetHomepageVideo();
  const removeVideo = useRemoveHomepageVideo();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [confirming, setConfirming] = useState(false);
  const videoId = current.data?.videoId ?? null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError(undefined);
    setVideo.mutate(url.trim(), {
      onSuccess: () => {
        setUrl("");
        toast({ title: t("staffAdmin.homepageVideo.saved"), tone: "ok" });
      },
      onError: (failure) => {
        const reason = failure instanceof ApiError && failure.code === "INVALID_YOUTUBE_URL" ? failure.message : "";
        setError(REASONS.includes(reason) ? t(`staffAdmin.homepageVideo.reason.${reason}`) : t("staffAdmin.errors.generic"));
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
        ) : videoId ? (
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- YouTube's own thumbnail, not a local image */}
            <img
              src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
              alt=""
              className="aspect-video w-48 rounded-control border border-border object-cover"
            />
            <div className="grid min-w-0 flex-1 gap-2">
              <p className="font-bold">{current.data?.title || videoId}</p>
              <div>
                <Button variant="danger" onClick={() => setConfirming(true)}>
                  {t("staffAdmin.homepageVideo.remove")}
                </Button>
              </div>
            </div>
          </div>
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
            <Button type="submit" loading={setVideo.isPending} disabled={url.trim() === ""}>
              {videoId ? t("staffAdmin.homepageVideo.replace") : t("staffAdmin.homepageVideo.save")}
            </Button>
          </div>
        </form>
      </Card>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("staffAdmin.homepageVideo.remove")}
        body={t("staffAdmin.homepageVideo.removeConfirm")}
        confirmLabel={t("staffAdmin.homepageVideo.remove")}
        tone="danger"
        onConfirm={async () => {
          await removeVideo.mutateAsync();
          toast({ title: t("staffAdmin.homepageVideo.removed"), tone: "ok" });
        }}
      />
    </div>
  );
}
