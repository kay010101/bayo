import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Stars } from "@/components/Stars";
import { f, money, num } from "@/i18n/format";
import { sql, type Product } from "@/lib/db";
import { imgSrcSet, imgUrl } from "@/lib/img";
import { GOVERNORATES } from "@/lib/iraq";
import { storeBaseUrl } from "@/lib/store-url";
import { avgText, countText, ratingSummaries } from "@/lib/reviews";
import { parseDesign, sectionOrder, sectionVisible, type SectionKey, type StoreDesign } from "@/lib/store-design";
import { BagIcon, BankIcon, CardIcon, CashIcon, ChatCheckIcon, InstagramIcon, PhotoPlaceholder, TruckIcon, WhatsAppIcon } from "./_ui/icons";
import { imageDims, loadStore, storeI18n } from "./store";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ c?: string }> };

export async function generateMetadata({ params, searchParams }: P): Promise<Metadata> {
  const store = await loadStore((await params).slug);
  if (!store) return {};
  const { c } = await searchParams;
  const { m } = await storeI18n(store);
  // One canonical address per page: the store's own domain when it has a live one, else its Bayo link.
  const home = storeBaseUrl(store);
  const alternates = /^https?:\/\//.test(home) ? { canonical: c ? `${home}?c=${encodeURIComponent(c)}` : home } : undefined;
  // The layout's default title is the store name; a category page puts the category first.
  return c
    ? { title: c, alternates }
    : { title: { absolute: store.tagline ? `${store.name}${m.store.listSep}${store.tagline}` : store.name }, alternates };
}

/** At or below this many left, the card and product page show "only {n} left". */
const LOW_STOCK = 3;
/** Recent published reviews in the home-page strip. */
const REVIEWS_STRIP = 8;

/**
 * Card photo width per breakpoint, per card layout (data-cards on the store root; the columns are CSS in
 * storefront.css, `.sf-grid`). `sizes` can't read CSS, so it follows the saved design.
 * - grid2: 2 columns on phones, 3 on tablets, 4 (max 268px) on desktop.
 * - grid1: 1 on phones, 2 from 640px, 3 (max 357px) from 1024px.
 * - list: a fixed thumbnail beside the text (7rem, 9rem from 768px).
 */
const GRID_SIZES: Record<StoreDesign["cards"], string> = {
  grid2: "(min-width: 1152px) 268px, (min-width: 1024px) calc(25vw - 20px), (min-width: 768px) calc(33vw - 22px), calc(50vw - 24px)",
  grid1: "(min-width: 1152px) 357px, (min-width: 1024px) calc(33vw - 32px), (min-width: 640px) calc(50vw - 24px), calc(100vw - 32px)",
  list: "(min-width: 768px) 144px, 112px",
};
/** How many cards are in the first visible row (fetched eagerly). */
const FIRST_ROW: Record<StoreDesign["cards"], number> = { grid2: 4, grid1: 2, list: 4 };

type StripReview = { id: string; rating: number; body: string; author: string; product_id: string; product_name: string };

export default async function StoreHome({ params, searchParams }: P) {
  const { slug } = await params;
  const { c } = await searchParams;
  const store = await loadStore(slug);
  if (!store) notFound();
  const { m, locale } = await storeI18n(store);
  const t = m.store.home;
  const st = m.store.stock;
  const ts = m.store.sections;
  const design = parseDesign(store.design);

  const [all, ratings, recent, zones] = await Promise.all([
    sql<Pick<Product, "id" | "name" | "price" | "compare_price" | "category" | "images" | "stock">[]>`
      select id, name, price, compare_price, category, images, stock
      from products where store_id = ${store.id} and is_visible and not is_draft
      -- Sold out goes to the end (home and category pages), so the first rows are things you can buy.
      order by (stock is not null and stock <= 0), sort desc, created_at desc`,
    ratingSummaries(store.id),
    sql<StripReview[]>`
      select r.id, r.rating, r.body, r.author, r.product_id, p.name as product_name
      from reviews r join products p on p.id = r.product_id
      where r.store_id = ${store.id} and r.status = 'published' and p.is_visible and not p.is_draft
      order by r.created_at desc, r.id
      limit ${REVIEWS_STRIP}`,
    sql<{ governorate: string }[]>`select governorate from delivery_zones where store_id = ${store.id} and enabled`,
  ]);
  const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
  const products = c ? all.filter((p) => p.category === c) : all;
  // Optional cover photo (stores.cover_image_id): shown above the name on the home page only, not on category pages.
  const cover = c ? null : store.cover_image_id;
  const dims = await imageDims([...products.map((p) => p.images[0]), cover]);
  const coverDims = cover ? dims(cover) : null;
  const wa = `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(f(t.waHello, { store: store.name }))}`;

  // The store's own rating: every published review, weighted by product.
  let reviewCount = 0;
  let reviewSum = 0;
  for (const r of ratings.values()) {
    reviewCount += r.count;
    reviewSum += r.avg * r.count;
  }
  const storeAvg = reviewCount ? reviewSum / reviewCount : 0;

  // Reassurance facts, only what this store really offers.
  const online = store.wayl_enabled && !!store.wayl_token_enc;
  const transferKinds = [...new Set(store.transfer_accounts.map((a) => a.kind))];
  const transfer = store.transfer_enabled && transferKinds.length > 0;
  const govs = GOVERNORATES.filter((g) => zones.some((z) => z.governorate === g));
  const delivery =
    govs.length === GOVERNORATES.length
      ? ts.deliveryAll
      : govs.length === 1
        ? f(ts.deliveryOne, { gov: m.common.governorates[govs[0]] ?? govs[0] })
        : govs.length > 1
          ? f(ts.deliverySome, { count: countText(ts.govCount, govs.length, locale) })
          : null;

  // Structured data for search engines (schema.org OnlineStore, a kind of Organization). "<" escaped for the script tag.
  const base = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: store.name,
    url: storeBaseUrl(store),
    ...(store.tagline ? { description: store.tagline } : {}),
    ...(store.logo_image_id ? { logo: `${base}${imgUrl(store.logo_image_id, 320)}` } : {}),
    ...(store.instagram ? { sameAs: [`https://instagram.com/${store.instagram}`] } : {}),
    contactPoint: { "@type": "ContactPoint", contactType: "customer service", telephone: `+${store.whatsapp}`, areaServed: "IQ" },
  };

  /**
   * Every section is always rendered (hidden ones with the `hidden` attribute) so the design editor's live preview
   * can show, hide and reorder them in place. A section with nothing to show renders empty and CSS hides it.
   */
  const wrap = (key: SectionKey, children: React.ReactNode) => (
    <section
      key={key}
      data-section={key}
      style={{ order: sectionOrder(design, key) }}
      hidden={!sectionVisible(design, key)}
      // The layout's skip link ("skip to products") lands here.
      {...(key === "products" ? { id: "sf-products", tabIndex: -1, className: "sf-skip-target scroll-mt-4" } : {})}
    >
      {children}
    </section>
  );

  const sections: Record<SectionKey, React.ReactNode> = {
    cover: c
      ? null
      : wrap(
          "cover",
          cover && coverDims ? (
            <div className="sf-cover sf-ph">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl(cover, 960)!}
                srcSet={imgSrcSet(cover, coverDims.width)}
                sizes="(min-width: 1152px) 1120px, calc(100vw - 32px)"
                width={coverDims.width}
                height={coverDims.height}
                alt=""
                fetchPriority="high"
                decoding="async"
                className="sf-img w-full h-full object-cover"
              />
            </div>
          ) : null,
        ),

    intro: c
      ? null
      : wrap(
          "intro",
          <div className="sf-intro">
            <h1 className="sf-display sf-hero-title text-balance">{store.name}</h1>
            {store.tagline && <p className="sf-tagline sf-muted mt-3 text-lg leading-relaxed text-pretty max-w-xl">{store.tagline}</p>}
            <span className="sf-rule" aria-hidden />
            <ul className="sf-social mt-5" aria-label={ts.social}>
              {store.instagram && (
                <li>
                  <a href={`https://instagram.com/${store.instagram}`} target="_blank" rel="noopener" className="sf-social-link">
                    <InstagramIcon className="w-[18px] h-[18px]" />
                    <span className="sr-only">{ts.instagram}: </span>
                    <span dir="ltr">@{store.instagram}</span>
                  </a>
                </li>
              )}
              <li>
                <a href={wa} target="_blank" rel="noopener" className="sf-social-link">
                  <WhatsAppIcon className="w-[18px] h-[18px]" />
                  {ts.whatsapp}
                </a>
              </li>
            </ul>
          </div>,
        ),

    categories: wrap(
      "categories",
      categories.length > 1 ? (
        // Scrolls sideways on phones; the edges fade so it is clear there is more.
        <nav aria-label={t.categories} className="sf-chips -mx-4">
          <ul className="flex gap-2 overflow-x-auto px-4 py-1.5">
            <li className="shrink-0">
              <Link href={`/s/${slug}`} className="sf-pill sf-chip" aria-current={!c ? "page" : undefined} scroll={false}>
                {t.all}
              </Link>
            </li>
            {categories.map((cat) => (
              <li key={cat} className="shrink-0">
                <Link href={`/s/${slug}?c=${encodeURIComponent(cat)}`} className="sf-pill sf-chip" aria-current={c === cat ? "page" : undefined} scroll={false}>
                  {cat}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null,
    ),

    products: wrap(
      "products",
      products.length === 0 ? (
        <div className="sf-card px-6 py-16 text-center grid justify-items-center">
          <span className="sf-icon-well" aria-hidden>
            <BagIcon className="w-7 h-7" />
          </span>
          <p className="sf-muted mt-4 text-lg max-w-sm text-pretty">{all.length === 0 ? t.empty : t.noneInCategory}</p>
          {all.length > 0 && (
            <Link href={`/s/${slug}`} className="sf-btn sf-btn-outline mt-6">
              {t.showAll}
            </Link>
          )}
        </div>
      ) : (
        <ul className="sf-grid">
          {products.map((p, i) => {
            const off = p.compare_price && p.compare_price > p.price ? Math.round((1 - p.price / p.compare_price) * 100) : 0;
            const img = p.images[0];
            const { width, height } = dims(img);
            // The first row is what a visitor sees first: fetch it right away, the rest as they scroll.
            const firstRow = i < FIRST_ROW[design.cards];
            // Sold out stays in the grid (people still find it), last, dimmed with a badge; few left gets a nudge.
            const soldOut = p.stock !== null && p.stock <= 0;
            const few = p.stock !== null && p.stock > 0 && p.stock <= LOW_STOCK;
            const r = ratings.get(p.id);
            return (
              <li key={p.id}>
                <Link href={`/s/${slug}/p/${p.id}`} className="sf-product group">
                  <div className="sf-shot sf-card sf-ph relative overflow-hidden">
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgUrl(img, 480)!}
                        srcSet={imgSrcSet(img, width)}
                        sizes={GRID_SIZES[design.cards]}
                        width={width}
                        height={height}
                        // The link already says the name (the heading below); a second copy in alt made it read twice.
                        alt=""
                        loading={firstRow ? "eager" : "lazy"}
                        fetchPriority={i < 2 ? "high" : undefined}
                        decoding="async"
                        className={`sf-img w-full h-full object-cover ${soldOut ? "opacity-50 grayscale" : ""}`}
                      />
                    ) : (
                      <PhotoPlaceholder />
                    )}
                    {soldOut ? (
                      <span className="sf-flag sf-flag-ink absolute top-2.5 start-2.5">{st.soldOut}</span>
                    ) : (
                      off > 0 && <span className="sf-flag absolute top-2.5 start-2.5">{f(t.discount, { n: off })}</span>
                    )}
                  </div>
                  {/* One order on every card: name, price (+ old price), then rating and stock on their own quiet lines. */}
                  <div className="sf-meta">
                    <h2 className={`sf-name ${soldOut ? "sf-muted" : ""}`}>{p.name}</h2>
                    <div className="sf-meta-row mt-1.5 flex flex-wrap items-baseline gap-x-2">
                      <span className={`sf-price ${soldOut ? "sf-muted" : ""}`}>{money(p.price, locale)}</span>
                      {off > 0 && (
                        <s className="sf-was text-sm">
                          <span className="sr-only">{t.oldPrice}: </span>
                          {money(p.compare_price!, locale)}
                        </s>
                      )}
                    </div>
                    {r && r.count > 0 && (
                      // Published verified reviews: a compact "★ 4.7 (12)".
                      <p className="sf-meta-row mt-1 text-sm flex items-center gap-1 tabular-nums">
                        <svg viewBox="0 0 24 24" aria-hidden className="w-3.5 h-3.5 shrink-0 -mt-px" fill="currentColor">
                          <path d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z" />
                        </svg>
                        <span aria-hidden className="font-semibold">{avgText(r.avg, locale)}</span>
                        <span aria-hidden className="sf-muted">({num(r.count, locale)})</span>
                        <span className="sr-only">{f(m.store.reviews.summaryLabel, { avg: avgText(r.avg, locale), count: countText(m.store.reviews.count, r.count, locale) })}</span>
                      </p>
                    )}
                    {few && <p className="sf-bad mt-1 text-sm font-semibold">{f(st.left, { n: num(p.stock!, locale) })}</p>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      ),
    ),

    reviews: wrap(
      "reviews",
      recent.length > 0 && reviewCount > 0 ? (
        <div className="sf-reviews">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <h2 className="sf-section-title sf-display">{ts.reviewsTitle}</h2>
            <p className="flex items-center gap-2 tabular-nums">
              <Stars value={storeAvg} size="w-5 h-5" />
              <span aria-hidden className="sf-display text-xl font-bold">{avgText(storeAvg, locale)}</span>
              <span aria-hidden className="sf-muted">· {countText(m.store.reviews.count, reviewCount, locale)}</span>
              <span className="sr-only">{f(m.store.reviews.summaryLabel, { avg: avgText(storeAvg, locale), count: countText(m.store.reviews.count, reviewCount, locale) })}</span>
            </p>
          </div>
          {/* Sideways strip on every screen size; the edges fade like the category chips. */}
          <ul className="sf-strip -mx-4 mt-5">
            {recent.map((r) => (
              <li key={r.id} className="sf-card sf-quote">
                <span className="flex">
                  <Stars value={r.rating} />
                  <span className="sr-only">{f(m.store.reviews.starOption, { n: r.rating, label: m.store.reviews.starLabels[r.rating - 1] ?? "" })}</span>
                </span>
                {r.body && (
                  <p dir="auto" className="mt-3 line-clamp-4 text-pretty [overflow-wrap:anywhere]">
                    {r.body}
                  </p>
                )}
                <p className="sf-muted mt-auto pt-3 text-sm leading-snug">
                  <bdi className="font-semibold" style={{ color: "var(--sf-fg)" }}>
                    {r.author || m.store.reviews.anonymous}
                  </bdi>{" "}
                  <Link href={`/s/${slug}/p/${r.product_id}`} className="sf-link">
                    {f(ts.reviewOf, { product: r.product_name })}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null,
    ),

    trust: wrap(
      "trust",
      <div className="sf-card sf-trust-band">
        <h2 className="sr-only">{ts.trustTitle}</h2>
        <ul className="sf-trust sf-trust-grid">
          {store.cod_enabled && (
            <li>
              <CashIcon />
              <span>
                <span className="sf-trust-k">{m.store.cart.cod}</span>
                <span className="block">{m.store.cart.codHint}</span>
              </span>
            </li>
          )}
          {transfer && (
            <li>
              <BankIcon />
              <span>
                <span className="sf-trust-k">{ts.transfer}</span>
                <span className="block">{transferKinds.map((k) => m.store.transfer.kinds[k] ?? k).join(m.store.listSep)}</span>
              </span>
            </li>
          )}
          {online && (
            <li>
              <CardIcon />
              <span>
                <span className="sf-trust-k">{m.store.cart.online}</span>
                <span className="block">{m.store.cart.onlineHint}</span>
              </span>
            </li>
          )}
          {delivery && (
            <li>
              <TruckIcon />
              <span>
                <span className="sf-trust-k">{delivery}</span>
                <span className="block">{ts.deliveryHint}</span>
              </span>
            </li>
          )}
          <li>
            <ChatCheckIcon />
            <span>
              <span className="sf-trust-k">{ts.waLabel}</span>
              <span className="block">{m.store.polish.trustWa}</span>
            </span>
          </li>
        </ul>
      </div>,
    ),
  };

  return (
    <div className="mx-auto max-w-6xl px-4">
      {!c && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />}
      <div className="sf-home">{Object.values(sections)}</div>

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
