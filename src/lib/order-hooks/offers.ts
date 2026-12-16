// Owned by the automatic-offers feature (Pro). Pure: no database, no server-only imports, so the checkout runs the
// very same math in the browser that the order API runs on the server (the server's answer is the one that counts).
import type { Locale } from "@/i18n/config";
import { count, f, money, num, type CountForms } from "@/i18n/format";
import type { Store } from "@/lib/db";
import { planFeatures } from "@/lib/plan";

/*
 * RULES (also in the dashboard copy):
 * 1. Only offers that are active and inside their dates (starts_at <= now < ends_at, both optional) apply, and only
 *    when planFeatures(store).autoOffers (Pro or trial). A store that drops to Basic keeps its offers in the database,
 *    but they stop applying.
 * 2. Item offers come first, then the coupon:
 *      offersDiscount = bundles + the best quantity discount
 *      couponDiscount = coupon applied to (subtotal - offersDiscount)   ← its minimum is checked on that amount too
 *      total          = subtotal - offersDiscount - couponDiscount + deliveryFee (after free delivery)
 *    so total >= deliveryFee >= 0 always.
 * 3. A piece gets at most one item offer: bundles are matched first (biggest saving first) and the pieces they use
 *    don't count toward a quantity discount. Of several quantity discounts only the best one applies.
 * 4. Free delivery stacks with everything. It looks at the cart subtotal before any discount ("orders over 50,000").
 *    Of several, the one with the lowest minimum that is reached applies (they all give the same thing).
 * 5. Every amount is whole IQD (percentages are rounded down), and the item discount never exceeds the subtotal.
 */

export type OfferKind = "free_delivery_over" | "qty_discount" | "bundle";
export const OFFER_KINDS: readonly OfferKind[] = ["free_delivery_over", "qty_discount", "bundle"];

export type FreeDeliveryParams = { min_subtotal: number };
/** product_ids null = every product. Exactly one of percent / fixed. */
export type QtyParams = { product_ids: string[] | null; min_qty: number; percent?: number; fixed?: number };
/** 2–4 different products. Exactly one of price (the bundle's price) / percent. */
export type BundleParams = { product_ids: string[]; price?: number; percent?: number };

export type OfferParams = FreeDeliveryParams | QtyParams | BundleParams;

/** An offer row as stored (or as the read API sends it). params is raw jsonb: always read through parseOfferParams. */
export type Offer = {
  id: string;
  kind: OfferKind | string;
  active: boolean;
  starts_at: Date | string | null;
  ends_at: Date | string | null;
  params: unknown;
  created_at?: Date | string;
};

export type OfferLine = { productId: string; price: number; qty: number };

export type AppliedOffer = {
  id: string;
  kind: OfferKind;
  /** Plain-language name of the offer, from `describe` (empty when none was given). */
  label: string;
  /** IQD the customer saves. For free delivery: the delivery fee that was waived. */
  amount: number;
  /** Snapshot of the rule, so an order can say later what it got even after the offer is edited or deleted. */
  params: OfferParams;
};

export type OffersResult = {
  /** Item discount from offers (bundles + quantity), whole IQD, never more than the subtotal. */
  discount: number;
  /** Delivery fee after offers (0 when free delivery applied). */
  deliveryFee: number;
  applied: AppliedOffer[];
};

export const OFFER_LIMITS = {
  maxPercent: 90,
  minQty: 2,
  maxQty: 99,
  bundleMin: 2,
  bundleMax: 4,
  maxIds: 200,
  maxAmount: 100_000_000,
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
const ids = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && UUID.test(x)).map((x) => x.toLowerCase()))] : null;

/** Validate raw params for a kind; anything malformed → null (the offer is then ignored, never half-applied). */
export function parseOfferParams(kind: OfferKind, raw: unknown): OfferParams | null;
export function parseOfferParams(kind: string, raw: unknown): OfferParams | null;
export function parseOfferParams(kind: string, raw: unknown): OfferParams | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const { maxPercent, minQty, maxQty, bundleMin, bundleMax, maxIds, maxAmount } = OFFER_LIMITS;
  const pct = (v: unknown) => (isInt(v) && v >= 1 && v <= maxPercent ? v : undefined);
  const amt = (v: unknown) => (isInt(v) && v >= 1 && v <= maxAmount ? v : undefined);
  if (kind === "free_delivery_over") {
    return isInt(p.min_subtotal) && p.min_subtotal >= 0 && p.min_subtotal <= maxAmount ? { min_subtotal: p.min_subtotal } : null;
  }
  if (kind === "qty_discount") {
    const list = p.product_ids === null || p.product_ids === undefined ? null : ids(p.product_ids);
    if (list && (list.length === 0 || list.length > maxIds)) return null;
    if (!isInt(p.min_qty) || p.min_qty < minQty || p.min_qty > maxQty) return null;
    const percent = pct(p.percent);
    const fixed = amt(p.fixed);
    if ((percent === undefined) === (fixed === undefined)) return null;
    return percent !== undefined ? { product_ids: list, min_qty: p.min_qty, percent } : { product_ids: list, min_qty: p.min_qty, fixed };
  }
  if (kind === "bundle") {
    const list = ids(p.product_ids);
    if (!list || list.length < bundleMin || list.length > bundleMax) return null;
    const percent = pct(p.percent);
    const price = amt(p.price);
    if ((percent === undefined) === (price === undefined)) return null;
    return percent !== undefined ? { product_ids: list, percent } : { product_ids: list, price };
  }
  return null;
}

const time = (v: Date | string | null | undefined) => (v == null ? null : new Date(v).getTime());

/** Active and inside its dates at `now`. */
export function isOfferLive(o: Pick<Offer, "active" | "starts_at" | "ends_at">, now: Date = new Date()) {
  if (!o.active) return false;
  const t = now.getTime();
  const s = time(o.starts_at);
  const e = time(o.ends_at);
  return (s === null || !(s > t)) && (e === null || e > t);
}

type Gate = Pick<Store, "plan"> | { autoOffers: boolean };
const allowed = (g: Gate) => ("autoOffers" in g ? g.autoOffers : planFeatures(g).autoOffers);

type LiveOffer = { id: string; kind: OfferKind; params: OfferParams; order: number };
/** The offers that apply now, parsed, oldest first (stable tie-break). */
function liveOffers(offers: readonly Offer[], now: Date): LiveOffer[] {
  const out: LiveOffer[] = [];
  offers.forEach((o, i) => {
    if (!(OFFER_KINDS as readonly string[]).includes(o.kind) || !isOfferLive(o, now)) return;
    const params = parseOfferParams(o.kind, o.params);
    if (params) out.push({ id: o.id, kind: o.kind as OfferKind, params, order: time(o.created_at) ?? i });
  });
  return out.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

/**
 * The one offers calculation, shared by the order API (truth) and the checkout (live preview). See RULES above.
 * `describe` turns an offer into its label (the API passes the store's language; leave it out for "").
 */
export function applyOffers(
  store: Gate,
  lines: readonly OfferLine[],
  subtotal: number,
  deliveryFee: number,
  offers: readonly Offer[],
  opts: { now?: Date; describe?: (o: { kind: OfferKind; params: OfferParams }) => string } = {},
): OffersResult {
  const sub = Math.max(0, Math.floor(Number(subtotal) || 0));
  const fee = Math.max(0, Math.floor(Number(deliveryFee) || 0));
  const none: OffersResult = { discount: 0, deliveryFee: fee, applied: [] };
  if (!allowed(store) || !offers.length) return none;
  const live = liveOffers(offers, opts.now ?? new Date());
  if (!live.length) return none;
  const label = (o: LiveOffer) => opts.describe?.({ kind: o.kind, params: o.params }) ?? "";

  // Pieces per product and their unit price (the lowest, if lines of one product disagree: never over-discount).
  const left = new Map<string, number>();
  const unit = new Map<string, number>();
  for (const l of lines) {
    const id = String(l.productId).toLowerCase();
    const q = Math.max(0, Math.floor(Number(l.qty) || 0));
    const p = Math.max(0, Math.floor(Number(l.price) || 0));
    if (!q) continue;
    left.set(id, (left.get(id) ?? 0) + q);
    unit.set(id, unit.has(id) ? Math.min(unit.get(id)!, p) : p);
  }

  const applied: AppliedOffer[] = [];

  // 1) Bundles, biggest saving per bundle first.
  const bundles = live
    .filter((o): o is LiveOffer & { params: BundleParams } => o.kind === "bundle")
    .map((o) => {
      const full = o.params.product_ids.reduce((a, id) => a + (unit.get(id) ?? 0), 0);
      const per = o.params.price !== undefined ? Math.max(0, full - o.params.price) : Math.floor((full * (o.params.percent ?? 0)) / 100);
      return { o, per };
    })
    .sort((a, b) => b.per - a.per || a.o.order - b.o.order);
  for (const { o, per } of bundles) {
    if (per <= 0) continue;
    const sets = Math.min(...o.params.product_ids.map((id) => left.get(id) ?? 0));
    if (sets < 1) continue;
    for (const id of o.params.product_ids) left.set(id, (left.get(id) ?? 0) - sets);
    applied.push({ id: o.id, kind: "bundle", label: label(o), amount: per * sets, params: o.params });
  }

  // 2) Quantity discounts on the pieces bundles didn't use: only the best one.
  let best: AppliedOffer | null = null;
  for (const o of live) {
    if (o.kind !== "qty_discount") continue;
    const q = o.params as QtyParams;
    const set = q.product_ids ? new Set(q.product_ids) : null;
    let pieces = 0;
    let value = 0;
    for (const [id, n] of left) {
      if (n <= 0 || (set && !set.has(id))) continue;
      pieces += n;
      value += n * (unit.get(id) ?? 0);
    }
    if (pieces < q.min_qty || value <= 0) continue;
    const amount = q.percent !== undefined ? Math.floor((value * q.percent) / 100) : Math.min(q.fixed ?? 0, value);
    if (amount > 0 && (!best || amount > best.amount)) best = { id: o.id, kind: "qty_discount", label: label(o), amount, params: q };
  }
  if (best) applied.push(best);

  // Never more than the subtotal: trim from the last offer back.
  let over = applied.reduce((a, x) => a + x.amount, 0) - sub;
  for (let i = applied.length - 1; i >= 0 && over > 0; i--) {
    const cut = Math.min(over, applied[i].amount);
    applied[i] = { ...applied[i], amount: applied[i].amount - cut };
    over -= cut;
  }
  const items = applied.filter((x) => x.amount > 0);
  const discount = items.reduce((a, x) => a + x.amount, 0);

  // 3) Free delivery: the lowest minimum that the (pre-discount) subtotal reaches.
  let deliveryOut = fee;
  const free = live
    .filter((o) => o.kind === "free_delivery_over" && sub >= (o.params as FreeDeliveryParams).min_subtotal)
    .sort((a, b) => (a.params as FreeDeliveryParams).min_subtotal - (b.params as FreeDeliveryParams).min_subtotal)[0];
  if (free && fee > 0) {
    items.push({ id: free.id, kind: "free_delivery_over", label: label(free), amount: fee, params: free.params });
    deliveryOut = 0;
  }
  return { discount, deliveryFee: deliveryOut, applied: items };
}

/**
 * Free-delivery progress for the checkout nudge: the lowest minimum among live offers, how much is still missing
 * (0 = reached) and how far along the cart is (0..1). null when the store has no live free-delivery offer.
 */
export function freeDeliveryProgress(store: Gate, subtotal: number, offers: readonly Offer[], now: Date = new Date()) {
  if (!allowed(store)) return null;
  const mins = liveOffers(offers, now)
    .filter((o) => o.kind === "free_delivery_over")
    .map((o) => (o.params as FreeDeliveryParams).min_subtotal);
  if (!mins.length) return null;
  const sub = Math.max(0, Math.floor(subtotal));
  const reached = mins.filter((m) => sub >= m);
  const min = reached.length ? Math.min(...reached) : Math.min(...mins);
  const missing = Math.max(0, min - sub);
  return { min, missing, ratio: min > 0 ? Math.min(1, sub / min) : 1 };
}

/** Every product id an offer names (for loading names / suggesting bundle partners). */
export function offerProductIds(kind: string, raw: unknown): string[] {
  const p = parseOfferParams(kind, raw);
  if (!p || !("product_ids" in p) || !p.product_ids) return [];
  return p.product_ids;
}

/** The words for offers, from m.store.offers.labels (store/*.ts). */
export type OfferLabelTexts = {
  freeDelivery: string;
  freeDeliveryOver: string;
  qtyPercent: string;
  qtyFixed: string;
  qtyPercentAll: string;
  qtyFixedAll: string;
  bundlePrice: string;
  bundlePercent: string;
  /** "{n} pieces" with the language's count forms (Arabic: قطعتين / 3 قطع …), used as {pieces} in the qty labels. */
  pieces: CountForms;
};

/**
 * One short line for an offer, e.g. "توصيل مجاني للطلبات فوق 50,000 د.ع", "اشتري قطعتين وخذ خصم 10%", "باقة بـ 45,000 د.ع".
 * `short` drops the minimum from free delivery ("توصيل مجاني"), for order lines where the minimum no longer matters.
 */
export function describeOffer(t: OfferLabelTexts, o: { kind: string; params: unknown }, locale: Locale, short = false): string {
  const p = parseOfferParams(o.kind, o.params);
  if (!p) return "";
  if (o.kind === "free_delivery_over") {
    const min = (p as FreeDeliveryParams).min_subtotal;
    return short || min <= 0 ? t.freeDelivery : f(t.freeDeliveryOver, { min: money(min, locale) });
  }
  if (o.kind === "qty_discount") {
    const q = p as QtyParams;
    const vars = {
      n: num(q.min_qty, locale),
      pieces: count(q.min_qty, t.pieces, locale),
      percent: num(q.percent ?? 0, locale),
      amount: money(q.fixed ?? 0, locale),
    };
    if (q.product_ids === null) return f(q.percent !== undefined ? t.qtyPercentAll : t.qtyFixedAll, vars);
    return f(q.percent !== undefined ? t.qtyPercent : t.qtyFixed, vars);
  }
  const b = p as BundleParams;
  return b.price !== undefined
    ? f(t.bundlePrice, { n: num(b.product_ids.length, locale), price: money(b.price, locale) })
    : f(t.bundlePercent, { n: num(b.product_ids.length, locale), percent: num(b.percent ?? 0, locale) });
}

/** Read an order's stored offers jsonb safely (old orders: []). */
export function storedOffers(raw: unknown): { id: string; kind: OfferKind; label: string; amount: number; params: unknown }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    if (typeof o.kind !== "string" || !(OFFER_KINDS as readonly string[]).includes(o.kind) || !isInt(o.amount) || o.amount < 0) return [];
    return [{ id: String(o.id ?? ""), kind: o.kind as OfferKind, label: typeof o.label === "string" ? o.label : "", amount: o.amount, params: o.params }];
  });
}
