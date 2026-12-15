import Link from "next/link";
import { Stars } from "@/components/Stars";
import type { Locale } from "@/i18n/config";
import { dateFmt, f, num } from "@/i18n/format";
import type { Messages } from "@/i18n/messages";
import { imgUrl } from "@/lib/img";
import { avgText, countText, type RatingSummary } from "@/lib/reviews";

export type PublicReview = { id: string; rating: number; body: string; image_id: string | null; author: string; created_at: Date };

/** "★ 4.7 · 12 تقييم" under the product title; links down to the list. */
export function RatingLine({ summary, m, locale, href }: { summary: RatingSummary; m: Messages; locale: Locale; href: string }) {
  const t = m.store.reviews;
  const avg = avgText(summary.avg, locale);
  const count = countText(t.count, summary.count, locale);
  return (
    <a href={href} className="mt-1 inline-flex items-center gap-2 min-h-11 text-sm tabular-nums hover:underline underline-offset-4">
      <Stars value={summary.avg} />
      <span aria-hidden className="font-semibold">{avg}</span>
      <span aria-hidden className="sf-muted">· {count}</span>
      <span className="sr-only">{f(t.summaryLabel, { avg, count })}</span>
    </a>
  );
}

/** Published reviews, newest first. Photos are thumbnails that open the full-size image. */
export function ReviewList({
  reviews,
  summary,
  m,
  locale,
  moreHref,
}: {
  reviews: PublicReview[];
  summary: RatingSummary;
  m: Messages;
  locale: Locale;
  /** Link to every review (?reviews=all), or null when all are shown. */
  moreHref: string | null;
}) {
  const t = m.store.reviews;
  const fmt = dateFmt(locale, { dateStyle: "medium" });
  const avg = avgText(summary.avg, locale);
  const count = countText(t.count, summary.count, locale);

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-14 md:mt-20 border-t sf-line pt-10 scroll-mt-20">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="reviews-title" className="sf-display text-2xl font-bold">{t.listTitle}</h2>
        <p className="flex items-center gap-2 tabular-nums">
          <Stars value={summary.avg} size="w-5 h-5" />
          <span aria-hidden className="sf-display text-xl font-bold">{avg}</span>
          <span aria-hidden className="sf-muted">· {count}</span>
          <span className="sr-only">{f(t.summaryLabel, { avg, count })}</span>
        </p>
      </div>

      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {reviews.map((r) => {
          const name = r.author || t.anonymous;
          const full = imgUrl(r.image_id);
          const thumb = imgUrl(r.image_id, 320);
          return (
            <li key={r.id} className="sf-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold [overflow-wrap:anywhere]">
                    <bdi>{name}</bdi>
                  </p>
                  <p className="sf-muted text-sm flex flex-wrap items-center gap-x-2">
                    <span className="inline-flex items-center gap-1">
                      <svg viewBox="0 0 24 24" aria-hidden className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                      {t.verified}
                    </span>
                    <time dateTime={new Date(r.created_at).toISOString()}>{fmt.format(new Date(r.created_at))}</time>
                  </p>
                </div>
                <span className="shrink-0 mt-1">
                  <Stars value={r.rating} />
                  <span className="sr-only">{f(t.starOption, { n: r.rating, label: t.starLabels[r.rating - 1] ?? "" })}</span>
                </span>
              </div>
              {r.body && (
                <p dir="auto" className="mt-3 whitespace-pre-line text-pretty [overflow-wrap:anywhere]">
                  {r.body}
                </p>
              )}
              {full && thumb && (
                <a
                  href={full}
                  target="_blank"
                  rel="noopener"
                  className="mt-3 inline-block overflow-hidden"
                  style={{ borderRadius: "min(var(--sf-radius), 12px)" }}
                  aria-label={f(t.photoOf, { name })}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" width={96} height={96} loading="lazy" decoding="async" className="sf-ph w-24 h-24 object-cover" />
                </a>
              )}
            </li>
          );
        })}
      </ul>

      {moreHref && (
        <Link href={moreHref} scroll={false} className="sf-btn sf-btn-outline mt-6">
          {t.more} ({num(summary.count, locale)})
        </Link>
      )}
    </section>
  );
}
