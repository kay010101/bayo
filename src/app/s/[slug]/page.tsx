import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { f, money, num } from "@/i18n/format";
import { sql, type Product } from "@/lib/db";
import { imgSrcSet, imgUrl } from "@/lib/img";
import { avgText, countText, ratingSummaries } from "@/lib/reviews";
import { BagIcon, PhotoPlaceholder, WhatsAppIcon } from "./_ui/icons";
import { imageDims, loadStore, storeI18n } from "./store";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string }> };

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const store = await loadStore((await params).slug);
  if (!store) return {};
  const { c } = await searchParams;
  const { m } = await storeI18n(store);
  // The layout's default title is the store name; a category page puts the category first.
  return c ? { title: c } : { title: { absolute: store.tagline ? `${store.name}${m.store.listSep}${store.tagline}` : store.name } };
}

/** At or below this many left, the card and product page show "only {n} left". */
const LOW_STOCK = 3;

/** Card width per breakpoint: 2 columns on phones, 3 on tablets, 4 (max 268px) on desktop. */
const GRID_SIZES = "(min-width: 1152px) 268px, (min-width: 1024px) calc(25vw - 20px), (min-width: 768px) calc(33vw - 22px), calc(50vw - 24px)";

export default async function StoreHome({ params, searchParams }: P) {
  const { slug } = await params;
  const { c } = await searchParams;
  const store = await loadStore(slug);
  if (!store) notFound();
  const { m, locale } = await storeI18n(store);
  const t = m.store.home;
  const st = m.store.stock;

  const all = await sql<Pick<Product, "id" | "name" | "price" | "compare_price" | "category" | "images" | "stock">[]>`
    select id, name, price, compare_price, category, images, stock
    from products where store_id = ${store.id} and is_visible and not is_draft order by sort desc, created_at desc`;
  const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
  const products = c ? all.filter((p) => p.category === c) : all;
  const [dims, ratings] = await Promise.all([imageDims(products.map((p) => p.images[0])), ratingSummaries(store.id)]);
  const boutique = store.theme === "boutique";
  const wa = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(f(t.waHello, { store: store.name }))}`;
  // Structured data for search engines (schema.org OnlineStore, a kind of Organization). "<" escaped for the script tag.
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: store.name,
    url: `${base}/s/${slug}`,
    ...(store.tagline ? { description: store.tagline } : {}),
    ...(store.logo_image_id ? { logo: `${base}${imgUrl(store.logo_image_id, 320)}` } : {}),
    ...(store.instagram ? { sameAs: [`https://instagram.com/${store.instagram}`] } : {}),
    contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: `+${store.whatsapp}`, areaServed: "IQ" },
  };

  return (
    <div className="mx-auto max-w-6xl px-4">
      {!c && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <section className={`py-10 md:py-14 ${boutique ? "text-center" : ""}`}>
        <h1 className={`sf-display font-bold leading-tight text-balance ${boutique ? "text-4xl md:text-6xl" : "text-3xl md:text-5xl"}`}>{store.name}</h1>
        {store.tagline && <p className={`sf-muted mt-3 text-lg text-pretty ${boutique ? "mx-auto" : ""} max-w-xl`}>{store.tagline}</p>}
      </section>

      {categories.length > 1 && (
        // Scrolls sideways on phones; the edges fade so it is clear there is more.
        <nav aria-label={t.categories} className="sf-chips -mx-4">
          <ul className={`flex gap-2 overflow-x-auto px-4 py-1 ${boutique ? "md:justify-center" : ""}`}>
            <li className="shrink-0">
              <Link href={`/s/${slug}`} className="sf-pill sf-chip" aria-current={!c ? "page" : undefined} scroll={false}>
                {t.all}
              </Link>
            </li>
            {categories.map((cat) => (
              <li key={cat} className="shrink-0">
                <Link
                  href={`/s/${slug}?c=${encodeURIComponent(cat)}`}
                  className="sf-pill sf-chip"
                  aria-current={c === cat ? "page" : undefined}
                  scroll={false}
                >
                  {cat}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      {products.length === 0 ? (
        <div className="sf-card mt-6 px-6 py-16 text-center grid justify-items-center gap-3">
          <span className="w-14 h-14 rounded-full grid place-items-center sf-muted" style={{ background: "var(--sf-bg)" }}>
            <BagIcon className="w-7 h-7" />
          </span>
          <p className="sf-muted text-lg max-w-sm text-pretty">{all.length === 0 ? t.empty : t.noneInCategory}</p>
          {all.length > 0 && (
            <Link href={`/s/${slug}`} className="sf-btn sf-btn-outline mt-2">
              {t.showAll}
            </Link>
          )}
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8">
          {products.map((p, i) => {
            const off = p.compare_price && p.compare_price > p.price ? Math.round((1 - p.price / p.compare_price) * 100) : 0;
            const img = p.images[0];
            const { width, height } = dims(img);
            // The first row is what a visitor sees first: fetch it right away, the rest as they scroll.
            const firstRow = i < 4;
            // Sold out stays in the grid (people still find it), dimmed with a badge; few left gets a nudge.
            const soldOut = p.stock !== null && p.stock <= 0;
            const few = p.stock !== null && p.stock > 0 && p.stock <= LOW_STOCK;
            return (
              <li key={p.id}>
                <Link href={`/s/${slug}/p/${p.id}`} className="sf-product group block rounded-[var(--sf-radius)]">
                  <div className="sf-card sf-ph relative aspect-[4/5] overflow-hidden">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgUrl(img, 480)!}
                        srcSet={imgSrcSet(img, width)}
                        sizes={GRID_SIZES}
                        width={width}
                        height={height}
                        alt={p.name}
                        loading={firstRow ? "eager" : "lazy"}
                        fetchPriority={i < 2 ? "high" : undefined}
                        decoding="async"
                        className={`sf-img w-full h-full object-cover ${soldOut ? "opacity-50 grayscale" : ""}`}
                      />
                    ) : (
                      <PhotoPlaceholder />
                    )}
                    {soldOut && (
                      <span
                        className="absolute top-2 start-2 rounded-full px-2.5 py-0.5 text-xs font-bold"
                        style={{ background: "var(--sf-fg)", color: "var(--sf-bg)" }}
                      >
                        {st.soldOut}
                      </span>
                    )}
                    {off > 0 && !soldOut && (
                      <span className="absolute top-2 start-2 rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: "var(--accent)", color: "var(--accent-fg)" }}>
                        {f(t.discount, { n: off })}
                      </span>
                    )}
                  </div>
                  <h2 className={`mt-3 font-medium leading-snug line-clamp-2 ${soldOut ? "sf-muted" : ""}`}>{p.name}</h2>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
                    <span className={`sf-display font-bold whitespace-nowrap ${soldOut ? "sf-muted" : ""}`}>{money(p.price, locale)}</span>
                    {off > 0 && (
                      <s className="sf-muted text-sm whitespace-nowrap">
                        <span className="sr-only">{t.oldPrice}: </span>
                        {money(p.compare_price!, locale)}
                      </s>
                    )}
                  </div>
                  {(() => {
                    // Published verified reviews: a compact "★ 4.7 (12)".
                    const r = ratings.get(p.id);
                    if (!r || r.count < 1) return null;
                    const avg = avgText(r.avg, locale);
                    return (
                      <p className="mt-0.5 text-sm flex items-center gap-1">
                        <svg viewBox="0 0 24 24" aria-hidden className="w-3.5 h-3.5 shrink-0" fill="currentColor">
                          <path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z" />
                        </svg>
                        <span aria-hidden className="font-semibold">{avg}</span>
                        <span aria-hidden className="sf-muted">({num(r.count, locale)})</span>
                        <span className="sr-only">{f(m.store.reviews.summaryLabel, { avg, count: countText(m.store.reviews.count, r.count, locale) })}</span>
                      </p>
                    );
                  })()}
                  {few && <p className="sf-bad mt-0.5 text-sm font-semibold">{f(st.left, { n: num(p.stock!, locale) })}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/* Order or ask on WhatsApp: small, in the bottom corner; the footer leaves room for it on phones. */}
      <a href={wa} target="_blank" rel="noopener" className="sf-fab sf-wa" aria-label={t.waFab}>
        <WhatsAppIcon className="w-6 h-6" />
        <span className="max-md:sr-only" aria-hidden>
          {m.store.footer.whatsapp}
        </span>
      </a>
    </div>
  );
}
