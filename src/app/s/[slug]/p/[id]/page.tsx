import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { f, money } from "@/i18n/format";
import { sql, type Product } from "@/lib/db";
import { imgUrl } from "@/lib/img";
import { OG_SIZE, ogImageUrl } from "@/lib/og/url";
import { storeAccess } from "@/lib/platform";
import { ratingSummaries } from "@/lib/reviews";
import { CashIcon, ChatCheckIcon, PhotoPlaceholder } from "../../_ui/icons";
import { imageDims, loadStore, storeI18n } from "../../store";
import { Beacon } from "../../_ui/Beacon";
import { TrackOnMount } from "../../_ui/pixel";
import { Gallery } from "./Gallery";
import { ProductBuy } from "./ProductBuy";
import { RatingLine, ReviewList, type PublicReview } from "./Reviews";

type P = { params: Promise<{ slug: string; id: string }> };
/** Published reviews shown at first; ?reviews=all shows up to REVIEWS_ALL. */
const REVIEWS_FIRST = 10;
const REVIEWS_ALL = 200;

/** Shared by generateMetadata and the page: one product query per request. */
const load = cache(async (slug: string, id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const store = await loadStore(slug);
  if (!store) return null;
  const [product] = await sql<Product[]>`select * from products where id = ${id} and store_id = ${store.id} and is_visible and not is_draft`;
  return product ? { store, product } : null;
});

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) return {};
  const { locale } = await storeI18n(data.store);
  const price = money(data.product.price, locale);
  const description = data.product.description ? `${price} · ${data.product.description.slice(0, 150)}` : price;
  // Share card (photo + name + price tag), see src/app/og. The URL changes when what it shows changes.
  const { product: pr, store: st } = data;
  const card = {
    url: ogImageUrl("p", pr.id, [pr.name, pr.price, pr.compare_price, pr.images[0], st.name, st.logo_image_id, st.accent, st.default_lang, st.plan, storeAccess(st).state]),
    ...OG_SIZE,
    alt: data.product.name,
  };
  return {
    title: data.product.name,
    description,
    openGraph: {
      title: data.product.name,
      description,
      images: [card],
    },
    twitter: { card: "summary_large_image", title: data.product.name, description, images: [card.url] },
  };
}

export default async function ProductPage({ params, searchParams }: P & { searchParams: Promise<{ reviews?: string }> }) {
  const { slug, id } = await params;
  const data = await load(slug, id);
  if (!data) notFound();
  const { store, product } = data;
  const allReviews = (await searchParams).reviews === "all";
  const [{ m, locale, dir }, dims, summaries, reviews] = await Promise.all([
    storeI18n(store),
    imageDims(product.images),
    ratingSummaries(store.id, [product.id]),
    sql<PublicReview[]>`
      select id, rating, body, image_id, author, created_at from reviews
      where product_id = ${product.id} and store_id = ${store.id} and status = 'published'
      order by created_at desc, id
      limit ${allReviews ? REVIEWS_ALL : REVIEWS_FIRST}`,
  ]);
  const rating = summaries.get(product.id) ?? null;
  const t = m.store.product;
  const off = product.compare_price && product.compare_price > product.price ? Math.round((1 - product.price / product.compare_price) * 100) : 0;
  // Structured data for search engines (schema.org Product). "<" is escaped so text can't close the script tag.
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(product.description ? { description: product.description.slice(0, 5000) } : {}),
    ...(product.images.length ? { image: product.images.slice(0, 5).map((img) => `${base}${imgUrl(img, 960)}`) } : {}),
    ...(product.category ? { category: product.category } : {}),
    sku: product.id,
    brand: { "@type": "Brand", name: store.name },
    offers: {
      "@type": "Offer",
      url: `${base}/s/${slug}/p/${product.id}`,
      price: product.price,
      priceCurrency: "IQD",
      availability: product.stock !== null && product.stock <= 0 ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: store.name },
    },
    // Verified-buyer reviews the merchant published (never pending or hidden ones).
    ...(rating && rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Math.round(rating.avg * 10) / 10,
            reviewCount: rating.count,
            bestRating: 5,
            worstRating: 1,
          },
          review: reviews.slice(0, 5).map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.author || m.store.reviews.anonymous },
            datePublished: new Date(r.created_at).toISOString().slice(0, 10),
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            ...(r.body ? { reviewBody: r.body } : {}),
          })),
        }
      : {}),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pt-3 pb-6 md:pt-6 md:pb-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <TrackOnMount key={product.id} event="ViewContent" data={{ ids: [product.id], name: product.name, value: product.price }} />
      <Beacon slug={slug} productId={product.id} />
      <Link href={`/s/${slug}`} className="sf-muted text-sm inline-flex items-center gap-1.5 min-h-11 hover:underline underline-offset-4 transition-colors hover:text-[color:var(--sf-fg)]">
        {/* Points back toward the start edge: right in Arabic/Kurdish, left in English. */}
        <svg viewBox="0 0 24 24" aria-hidden className={`w-4 h-4 ${dir === "rtl" ? "-scale-x-100" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5M11 6l-6 6 6 6" />
        </svg>
        {t.back}
      </Link>

      <div className="mt-1 grid md:grid-cols-2 gap-6 md:gap-12 lg:gap-16 items-start">
        {product.images.length > 0 ? (
          <Gallery name={product.name} images={product.images.map((id) => ({ id, dims: dims(id) }))} />
        ) : (
          <div className="sf-card relative aspect-[4/5] md:sticky md:top-20">
            <PhotoPlaceholder />
          </div>
        )}

        <div className="md:pt-2">
          {product.category && <p className="sf-eyebrow mb-2">{product.category}</p>}
          <h1 className="sf-display text-[1.75rem] md:text-4xl font-bold leading-tight text-balance">{product.name}</h1>
          {rating && rating.count > 0 && <RatingLine summary={rating} m={m} locale={locale} href="#reviews" />}
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="sf-price text-[1.7rem] leading-none">{money(product.price, locale)}</span>
            {off > 0 && (
              <>
                <s className="sf-was text-lg">
                  <span className="sr-only">{m.store.home.oldPrice}: </span>
                  {money(product.compare_price!, locale)}
                </s>
                <span className="sf-flag">{f(m.store.home.discount, { n: off })}</span>
              </>
            )}
          </div>

          <ProductBuy
            slug={slug}
            storeName={store.name}
            whatsapp={store.whatsapp}
            product={{ id: product.id, name: product.name, price: product.price, options: product.options, image: product.images[0] ?? null, stock: product.stock }}
          />

          {/* How ordering works here, said once and only what is true for this store. */}
          <ul className="sf-trust mt-6 border-t sf-line pt-6">
            {store.cod_enabled && (
              <li>
                <CashIcon />
                <span>
                  <span className="font-semibold" style={{ color: "var(--sf-fg)" }}>{m.store.cart.cod}</span>
                  {m.store.listSep}
                  {m.store.cart.codHint}
                </span>
              </li>
            )}
            <li>
              <ChatCheckIcon />
              <span>{m.store.polish.trustWa}</span>
            </li>
          </ul>

          {product.description && (
            <div className="mt-6 border-t sf-line pt-6">
              <h2 className="sf-display text-lg font-bold mb-2">{t.details}</h2>
              <p className="sf-prose whitespace-pre-line text-pretty">{product.description}</p>
            </div>
          )}
        </div>
      </div>

      {rating && rating.count > 0 && reviews.length > 0 && (
        <ReviewList
          reviews={reviews}
          summary={rating}
          m={m}
          locale={locale}
          moreHref={!allReviews && rating.count > reviews.length ? `/s/${slug}/p/${product.id}?reviews=all#reviews` : null}
        />
      )}
    </div>
  );
}
