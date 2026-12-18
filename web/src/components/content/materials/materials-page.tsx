"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { usePublicMaterialTopics, usePublicMaterials, type PublicMaterial } from "@/lib/api/content/materials";
import { PdfAttachmentCard } from "@/components/ui/file/pdf-attachment-card";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Reveal } from "@/components/ui/reveal";
import { cn } from "@/components/ui/cn";

/** The materials page: a headline band, then the free PDFs. With the bookstore on, the Library's "Free Books" filter shows the same list. */
export function MaterialsPage() {
  const { t } = useLocale();
  return (
    <div className="flex flex-col">
      <section aria-labelledby="materials-title" className="bg-band bg-[linear-gradient(160deg,color-mix(in_oklab,var(--band)_86%,black)_0%,var(--band)_55%,color-mix(in_oklab,var(--band)_84%,#3b6cc4)_100%)] px-4 py-12 text-on-band md:py-16">
        <div className="mx-auto max-w-6xl">
          <p className="text-label font-bold text-accent">{t("materials.title")}</p>
          <h1 id="materials-title" className="mt-2 font-display text-[30px] font-extrabold leading-tight tracking-[-0.01em] md:text-[40px]">
            {t("materials.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-body text-on-band/80">{t("materials.lead")}</p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-10 md:py-14">
        <MaterialsList />
      </section>
    </div>
  );
}

/** The free PDFs: topic chips and search, then each PDF to read in the page or save. `wide` puts the chips and the search on one line and the PDFs in two columns. */
export function MaterialsList({ wide = true }: { wide?: boolean }) {
  const { t, locale } = useLocale();
  const [topic, setTopic] = useState("");
  const [text, setText] = useState("");
  const topics = usePublicMaterialTopics();
  const list = usePublicMaterials(topic, text);
  const items = list.data ?? [];

  return (
    <div>
      <div className={cn("mb-6 flex flex-col gap-4", wide && "md:flex-row md:items-center md:justify-between")}>
        <div role="group" aria-label={t("materials.topicLabel")} className="flex flex-wrap gap-2">
          <TopicChip active={topic === ""} onClick={() => setTopic("")} label={t("materials.allTopics")} />
          {(topics.data ?? []).map((item) => (
            <TopicChip
              key={item.id}
              active={topic === item.id}
              onClick={() => setTopic(item.id)}
              label={locale === "bn" ? item.titleBn : item.titleEn}
            />
          ))}
        </div>
        <div className={cn("w-full", wide && "md:max-w-xs")}>
          <SearchInput value={text} onChange={setText} placeholder={t("materials.searchPlaceholder")} id="materials-search" />
        </div>
      </div>

      {list.isPending ? (
        <Skeleton variant="card" count={3} />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState title={text ? t("materials.noMatch") : t("materials.empty")} />
      ) : (
        <ul className={cn("grid gap-4", wide && "md:grid-cols-2")}>
          {items.map((item, index) => (
            <Reveal key={item.id} as="li" index={index % 4} className="min-w-0">
              <MaterialRow item={item} />
            </Reveal>
          ))}
        </ul>
      )}
    </div>
  );
}

function TopicChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 items-center rounded-full border px-4 text-meta font-semibold fx-transition duration-200",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        active ? "border-band bg-band text-on-band" : "border-border bg-card text-text hover:border-accent",
      )}
    >
      {label}
    </button>
  );
}

/** One PDF: its title and description in the page's language, and the card that views or saves it. */
function MaterialRow({ item }: { item: PublicMaterial }) {
  const { locale } = useLocale();
  const title = locale === "bn" ? item.titleBn : item.titleEn;
  const description = locale === "bn" ? item.descriptionBn : item.descriptionEn;
  return (
    <article className="flex h-full min-w-0 flex-col gap-4 rounded-card border border-border bg-card p-5 fx-transition duration-200 hover:border-accent">
      <div className="flex min-w-0 gap-4">
        <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent ring-1 ring-accent/30">
          <FileText className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-card-title font-bold leading-snug text-text">{title}</h2>
          {description ? <p className="mt-1 text-meta leading-relaxed text-muted">{description}</p> : null}
        </div>
      </div>
      <div className="mt-auto">
        <PdfAttachmentCard url={`/api/v1/public/materials/${item.id}/file`} fileName={`${title}.pdf`} byteSize={item.byteSize} title={title} />
      </div>
    </article>
  );
}
