// Server-side loaders for automatic offers and cart suggestions (Pro). Used by the read API next to this file and by
// the product page. Every loader checks planFeatures(store).autoOffers itself, so a Basic store gets nothing.
import { sql, type Store } from "@/lib/db";
import { isOfferLive, offerProductIds, parseOfferParams, type Offer } from "@/lib/order-hooks/offers";
import { planFeatures } from "@/lib/plan";

/** stores.upsell_enabled (added in the Pro features wave; missing from older Store types → treated as on). */
export const upsellOn = (store: Store) => (store as Store & { upsell_enabled?: boolean }).upsell_enabled !== false;

/** A product suggested next to the cart / product page. hasOptions: needs a size/colour first (link, not one-tap add). */
export type Suggestion = {
  id: string;
  name: string;
  price: number;
  comparePrice: number | null;
  image: string | null;
  hasOptions: boolean;
  /** Pieces left (null = not tracked). */
  stock: number | null;
  /** In one of the store's live bundles with the product(s) asked about. */
  bundle: boolean;
};

/** Offers that apply right now, oldest first, with their params already validated. Empty for Basic stores. */
export async function liveOffers(store: Store): Promise<Offer[]> {
  if (!planFeatures(store).autoOffers) return [];
  const rows = await sql<Offer[]>`
    select id, kind, active, starts_at, ends_at, params, created_at from offers
    where store_id = ${store.id} and active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
    order by created_at, id
    limit 50`;
  const now = new Date();
  return rows.filter((o) => isOfferLive(o, now) && parseOfferParams(o.kind, o.params) !== null);
}

/** What the browser gets: only what applyOffers needs. */
export const publicOffer = (o: Offer) => ({
  id: o.id,
  kind: o.kind,
  active: true,
  starts_at: o.starts_at ? new Date(o.starts_at).toISOString() : null,
  ends_at: o.ends_at ? new Date(o.ends_at).toISOString() : null,
  params: o.params,
  created_at: o.created_at ? new Date(o.created_at).toISOString() : null,
});

/** Product ids that share a live bundle with any of `ids` (not including `ids` themselves). */
export function bundlePartners(ids: readonly string[], offers: readonly Offer[]) {
  const mine = new Set(ids.map((x) => x.toLowerCase()));
  const out = new Set<string>();
  for (const o of offers) {
    if (o.kind !== "bundle") continue;
    const list = offerProductIds(o.kind, o.params);
    if (!list.some((x) => mine.has(x))) continue;
    for (const x of list) if (!mine.has(x)) out.add(x);
  }
  return [...out];
}

type Row = { id: string; name: string; price: number; compare_price: number | null; image: string | null; stock: number | null; has_options: boolean; partner: boolean };

/**
 * Up to `limit` products that go with `ids` (the cart, or the product being viewed): bundle partners first, then
 * products from the same categories. Only what a customer can buy now (visible, not a draft, in stock) and never
 * one of `ids`. Empty when the store is Basic or turned suggestions off.
 */
export async function suggestionsFor(store: Store, ids: readonly string[], offers: readonly Offer[], limit = 4): Promise<Suggestion[]> {
  if (!planFeatures(store).autoOffers || !upsellOn(store) || !ids.length) return [];
  const partners = bundlePartners(ids, offers);
  const rows = await sql<Row[]>`
    select p.id, p.name, p.price, p.compare_price, p.images[1] as image, p.stock,
           jsonb_array_length(case when jsonb_typeof(p.options) = 'array' then p.options else '[]'::jsonb end) > 0 as has_options,
           p.id = any(${partners}::uuid[]) as partner
    from products p
    where p.store_id = ${store.id} and p.is_visible and not p.is_draft and (p.stock is null or p.stock > 0)
      and not (p.id = any(${ids as string[]}::uuid[]))
      and (
        p.id = any(${partners}::uuid[])
        or (p.category <> '' and p.category in (
          select c.category from products c where c.store_id = ${store.id} and c.id = any(${ids as string[]}::uuid[]) and c.category <> ''))
      )
    order by partner desc, p.sort, p.created_at desc
    limit ${Math.max(1, Math.min(12, limit))}`;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    price: r.price,
    comparePrice: r.compare_price && r.compare_price > r.price ? r.compare_price : null,
    image: r.image ?? null,
    hasOptions: r.has_options,
    stock: r.stock,
    bundle: r.partner,
  }));
}
