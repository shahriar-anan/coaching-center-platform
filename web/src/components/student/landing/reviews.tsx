import { useRef } from "react";
import { Quote } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Section } from "@/components/student/landing/section";
import { useInView } from "@/components/student/landing/in-view";
import { Avatar } from "@/components/ui/file/avatar";
import { Stars } from "@/components/ui/stars";
import { useLocale } from "@/i18n/locale-context";
import { useFeaturedReviews, type FeaturedReview } from "@/lib/api/exam/reviews";
import { apiUrl } from "@/lib/config";
import { formatNumber, pickTitle } from "@/lib/format";

/**
 * The staff-picked student reviews as a wall of masonry columns: the newest set in larger type, three columns from large width,
 * two from medium, and a stack on phones. When the wall first scrolls into view the cards rise in one after another; on hover a
 * card lifts, its edge turns gold and its quote mark tips. The large card has a slow gold light running round its edge. All of
 * it stays still with reduced motion or inside data-calm. The whole section is left out when nothing is featured or the read
 * fails.
 */
export function Reviews() {
  const { t } = useLocale();
  const featured = useFeaturedReviews();
  const wall = useRef<HTMLUListElement>(null);
  const shown = useInView(wall, 0.15);
  const items = featured.data ?? [];
  if (featured.isPending || featured.isError || items.length === 0) return null;

  return (
    <Section id="landing-reviews" title={t("reviews.landing.title")}>
      {/* Masonry columns: each card keeps its own height, so short and long comments sit together with no gaps. */}
      <ul ref={wall} className="gap-5 md:columns-2 lg:columns-3 [&>li]:mb-5">
        {items.map((review, index) => (
          <li
            key={review.id}
            className={cn("min-w-0 break-inside-avoid", shown ? "fx:animate-rise-in" : "fx:opacity-0")}
            style={{ animationDelay: `${index * 110}ms`, animationDuration: "650ms" }}
          >
            <ReviewQuote review={review} large={index === 0 && items.length > 2} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** One review: a gold quote mark, the comment, then the reviewer's picture or initials, name, what it is about, and the stars. */
function ReviewQuote({ review, large }: { review: FeaturedReview; large: boolean }) {
  const { t, locale } = useLocale();
  const target = pickTitle({ titleEn: review.targetTitleEn, titleBn: review.targetTitleBn }, locale);
  const figure = (
    <figure
      className={cn(
        "group relative flex flex-col gap-5 rounded-card bg-card text-start fx-transition duration-300",
        large ? "p-6 md:p-7" : "border border-border p-5 hover:border-accent/70 fx:hover:-translate-y-1 fx:hover:shadow-elev-2",
      )}
    >
      <Quote
        aria-hidden="true"
        className={cn(
          "shrink-0 origin-bottom-left fill-accent/20 text-accent fx-transition duration-300 fx:group-hover:-rotate-12 fx:group-hover:scale-110 group-hover:fill-accent/40",
          large ? "size-8" : "size-6",
        )}
      />
      <blockquote>
        <p className={cn("whitespace-pre-line text-text", large ? "text-lg font-semibold leading-relaxed" : "text-body")}>
          {review.comment}
        </p>
      </blockquote>
      <figcaption className="flex items-center gap-3 border-t border-border pt-4">
        <Avatar src={review.photoUrl ? apiUrl(review.photoUrl) : null} name={review.name} size={large ? 52 : 44} />
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="font-bold text-text">{review.name}</span>
          {target ? <span className="line-clamp-1 text-meta text-muted">{target}</span> : null}
        </span>
        <Stars value={review.rating} label={t("reviews.stars.outOf", { n: formatNumber(review.rating, locale) })} />
      </figcaption>
    </figure>
  );
  if (!large) return figure;
  // The large card sits inside a 2 px frame whose gold light turns slowly round it: a conic gradient, larger than the frame,
  // spinning behind the card. With motion off it is a still gold arc.
  return (
    <div className="group/frame relative overflow-hidden rounded-card bg-border p-[2px] shadow-elev-1 fx-transition duration-300 fx:hover:-translate-y-1 fx:hover:shadow-elev-2">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-[60%] bg-[conic-gradient(from_0deg,transparent_0deg,transparent_250deg,var(--accent)_320deg,transparent_360deg)] fx:animate-[spin_7s_linear_infinite] motion-reduce:animate-none"
      />
      <div className="relative rounded-[calc(var(--radius-card-value)-2px)] bg-card">{figure}</div>
    </div>
  );
}
