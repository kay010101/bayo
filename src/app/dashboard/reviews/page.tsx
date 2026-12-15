import type { Metadata } from "next";
import Link from "next/link";
import { SubmitButton } from "@/components/FormBits";
import { Stars } from "@/components/Stars";
import { getI18n } from "@/i18n/server";
import { dateFmt, f, num } from "@/i18n/format";
import { requireStore } from "@/lib/auth";
import { sql } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { REVIEW_STATUSES, type Review, type ReviewStatus } from "@/lib/reviews";
import { setReviewStatus } from "./actions";
import { DeleteReviewButton } from "./ReviewParts";
import { EmptyState, PageHeader, pill, pillRow } from "../_ui/kit";

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.dashboard.reviews.title };
}

type Row = Pick<Review, "id" | "rating" | "body" | "image_id" | "author" | "status" | "created_at" | "product_id"> & {
  product_name: string;
  product_image: string | null;
  order_ref: string;
};

const LIMIT = 200;

export default async function ReviewsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { store } = await requireStore();
  const { m, locale } = await getI18n();
  const t = m.dashboard.reviews;
  const sp = await searchParams;
  const tab: ReviewStatus = (REVIEW_STATUSES as readonly string[]).includes(sp.tab ?? "") ? (sp.tab as ReviewStatus) : "pending";
  const fmt = dateFmt(locale, { dateStyle: "medium" });

  const [counts, rows] = await Promise.all([
    sql<{ status: ReviewStatus; n: number }[]>`
      select status, count(*)::int as n from reviews where store_id = ${store.id} group by status`,
    sql<Row[]>`
      select r.id, r.rating, r.body, r.image_id, r.author, r.status, r.created_at, r.product_id,
             p.name as product_name, p.images[1] as product_image, o.ref as order_ref
      from reviews r
      join products p on p.id = r.product_id
      join orders o on o.id = r.order_id
      where r.store_id = ${store.id} and r.status = ${tab}
      order by r.created_at desc, r.id
      limit ${LIMIT}`,
  ]);
  const countOf = (s: ReviewStatus) => counts.find((c) => c.status === s)?.n ?? 0;

  return (
    <div className="grid gap-6">
      <PageHeader title={t.title} sub={t.intro} back={{ href: "/dashboard/products", label: m.dashboard.products.back }} />

      <nav aria-label={t.tabsLabel} className={pillRow}>
        {REVIEW_STATUSES.map((s) => (
          <Link key={s} href={`/dashboard/reviews${s === "pending" ? "" : `?tab=${s}`}`} aria-current={tab === s ? "page" : undefined} className={pill(tab === s)}>
            {t.tabs[s]}
            <span className={`tabular-nums ${tab === s ? "opacity-80" : "text-muted"}`}>({num(countOf(s), locale)})</span>
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <EmptyState
          icon="star"
          action={
            <Link href={tab === "pending" ? "/dashboard/reviews?tab=published" : "/dashboard/reviews"} className="btn btn-sm btn-quiet min-h-11">
              {tab === "pending" ? t.tabs.published : t.tabs.pending}
            </Link>
          }
        >
          {t.empty[tab]}
        </EmptyState>
      ) : (
        <ul className="grid gap-4">
          {rows.map((r) => {
            const name = r.author || t.anonymous;
            const thumb = imgUrl(r.product_image, 160);
            const photo = imgUrl(r.image_id);
            return (
              <li key={r.id} className="panel p-5 md:p-6">
                <div className="flex items-start gap-3">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={thumb} alt="" width={48} height={48} className="w-12 h-12 shrink-0 rounded-[12px] object-cover bg-chip" />
                  ) : (
                    <span aria-hidden className="w-12 h-12 shrink-0 rounded-[12px] bg-chip" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug line-clamp-2">{r.product_name}</p>
                    <p className="mt-0.5 text-sm text-muted flex flex-wrap gap-x-3">
                      <bdi className="text-ink font-medium">{name}</bdi>
                      <time dateTime={new Date(r.created_at).toISOString()}>{fmt.format(new Date(r.created_at))}</time>
                      <Link href={`/dashboard/orders?q=${r.order_ref}`} className="text-bayo font-medium hover:underline underline-offset-4">
                        {f(t.order, { ref: r.order_ref })}
                      </Link>
                    </p>
                  </div>
                </div>

                <p className="mt-3 flex items-center gap-2">
                  <Stars value={r.rating} size="w-5 h-5" className="text-ink" />
                  <span className="text-sm font-medium tabular-nums">{f(t.stars, { n: num(r.rating, locale) })}</span>
                </p>
                {r.body ? (
                  <p dir="auto" className="mt-2 whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">
                    {r.body}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted">{t.noText}</p>
                )}
                {photo && (
                  <a href={photo} target="_blank" rel="noopener" className="mt-3 inline-block rounded-[12px] overflow-hidden" aria-label={t.photo}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl(r.image_id, 320)!} alt="" width={112} height={112} loading="lazy" className="w-28 h-28 object-cover bg-chip" />
                  </a>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                  {r.status !== "published" && (
                    <form action={setReviewStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value="published" />
                      <SubmitButton className="btn btn-sm btn-primary max-sm:min-h-11" pending={m.common.loading}>
                        <span aria-hidden>{t.publish}</span>
                        <span className="sr-only">{f(t.publishLabel, { name })}</span>
                      </SubmitButton>
                    </form>
                  )}
                  {r.status !== "hidden" && (
                    <form action={setReviewStatus}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value="hidden" />
                      <SubmitButton className="btn btn-sm btn-quiet max-sm:min-h-11" pending={m.common.loading}>
                        <span aria-hidden>{t.hide}</span>
                        <span className="sr-only">{f(t.hideLabel, { name })}</span>
                      </SubmitButton>
                    </form>
                  )}
                  <div className="ms-auto">
                    <DeleteReviewButton id={r.id} name={name} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
