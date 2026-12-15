"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { f, latinDigits, money } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { checkIqd, parseIqd } from "@/lib/money";
import { OFFER_KINDS, OFFER_LIMITS, parseOfferParams, type OfferKind, type OfferParams } from "@/lib/order-hooks/offers";
import { planFeatures } from "@/lib/plan";

export type OfferState = { ok?: string; error?: string; field?: string; at?: number } | undefined;

// Owner only (offers are money off every order) and Pro only (planFeatures().autoOffers; trial counts).
// Every action starts with requireOwner() and scopes every read/write by store.id.

const MAX_OFFERS = 50;

/** "" → null, a clean whole number → n, anything else → NaN. Accepts Arabic/Persian digits. */
function optInt(v: FormDataEntryValue | null) {
  const s = latinDigits(String(v ?? "")).replace(/[\s,٬،%٪]/g, "");
  if (!s) return null;
  if (!/^\d{1,9}$/.test(s)) return NaN;
  return Number(s);
}

/** Today in Baghdad as YYYY-MM-DD (Iraq is UTC+3 all year). */
const baghdadToday = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && s >= "2020-01-01" && s <= "2100-01-01";

async function gate() {
  const me = await requireOwner();
  const { m, locale } = await getI18n();
  return { ...me, m, locale, pro: planFeatures(me.store).autoOffers };
}

/** Create (no id) or replace (id) an offer. The whole rule is re-validated here; the form's preview is only a hint. */
export async function saveOffer(_: OfferState, form: FormData): Promise<OfferState> {
  const { store, m, locale, pro } = await gate();
  const t = m.dashboard.offers;
  const e = t.errors;
  if (!pro) return { error: t.lockBody };

  const id = String(form.get("id") ?? "");
  if (id && !isUuid(id)) return { error: e.notFound };

  const kind = String(form.get("kind") ?? "") as OfferKind;
  if (!OFFER_KINDS.includes(kind)) return { error: e.kind, field: "kind" };

  const moneyErr = (v: ReturnType<typeof checkIqd>, invalid: string) =>
    v === "tooSmall" ? e.moneyTooSmall : v === "tooBig" ? e.moneyTooBig : invalid;

  // Products: only ids of this store's products count (anything else is dropped silently, then counted).
  const wanted = [...new Set(form.getAll("product_ids").map(String).filter(isUuid).map((x) => x.toLowerCase()))].slice(0, OFFER_LIMITS.maxIds);
  const owned = wanted.length
    ? await sql<{ id: string; price: number }[]>`
        select id, price from products where store_id = ${store.id} and id = any(${wanted}::uuid[])`
    : [];
  const productIds = wanted.filter((x) => owned.some((p) => p.id.toLowerCase() === x));

  let params: OfferParams;
  if (kind === "free_delivery_over") {
    const min = parseIqd(String(form.get("min_subtotal") ?? ""));
    const bad = checkIqd(min, { allowZero: true, max: OFFER_LIMITS.maxAmount });
    if (bad) return { error: moneyErr(bad, e.minSubtotal), field: "min_subtotal" };
    params = { min_subtotal: min! };
  } else if (kind === "qty_discount") {
    const all = form.get("scope") !== "some";
    if (!all && !productIds.length) return { error: e.products, field: "products" };
    const minQty = optInt(form.get("min_qty"));
    if (minQty == null || Number.isNaN(minQty) || minQty < OFFER_LIMITS.minQty || minQty > OFFER_LIMITS.maxQty)
      return { error: e.minQty, field: "min_qty" };
    const base = { product_ids: all ? null : productIds, min_qty: minQty };
    if (form.get("dtype") === "fixed") {
      const amount = parseIqd(String(form.get("fixed") ?? ""));
      const bad = checkIqd(amount, { max: OFFER_LIMITS.maxAmount });
      if (bad) return { error: moneyErr(bad, e.fixed), field: "fixed" };
      params = { ...base, fixed: amount! };
    } else {
      const p = optInt(form.get("percent"));
      if (p == null || Number.isNaN(p) || p < 1 || p > OFFER_LIMITS.maxPercent) return { error: e.percent, field: "percent" };
      params = { ...base, percent: p };
    }
  } else {
    if (productIds.length < OFFER_LIMITS.bundleMin || productIds.length > OFFER_LIMITS.bundleMax) return { error: e.bundleCount, field: "products" };
    if (form.get("bmode") === "percent") {
      const p = optInt(form.get("bpercent"));
      if (p == null || Number.isNaN(p) || p < 1 || p > OFFER_LIMITS.maxPercent) return { error: e.percent, field: "bpercent" };
      params = { product_ids: productIds, percent: p };
    } else {
      const price = parseIqd(String(form.get("bprice") ?? ""));
      const bad = checkIqd(price, { max: OFFER_LIMITS.maxAmount });
      if (bad) return { error: moneyErr(bad, e.bundlePrice), field: "bprice" };
      const full = owned.reduce((a, p) => a + p.price, 0);
      if (price! >= full) return { error: f(e.bundleTooHigh, { full: money(full, locale) }), field: "bprice" };
      params = { product_ids: productIds, price: price! };
    }
  }
  // Same validator the order API uses: what is saved is exactly what will apply.
  if (!parseOfferParams(kind, params)) return { error: e.kind, field: "kind" };

  // Dates (Baghdad days): from the start of the first day to the end of the last; both optional.
  const startsRaw = String(form.get("starts") ?? "").trim();
  const endsRaw = String(form.get("ends") ?? "").trim();
  if ((startsRaw && !isDay(startsRaw)) || (endsRaw && !isDay(endsRaw))) return { error: e.dates, field: "dates" };
  if (endsRaw && (endsRaw < baghdadToday() || (startsRaw && endsRaw < startsRaw))) return { error: e.dates, field: "dates" };
  const startsAt = startsRaw ? `${startsRaw}T00:00:00+03:00` : null;
  const endsAt = endsRaw ? `${endsRaw}T23:59:59.999+03:00` : null;

  if (id) {
    const rows = await sql`
      update offers set kind = ${kind}, params = ${sql.json(params)}, starts_at = ${startsAt}, ends_at = ${endsAt}
      where id = ${id} and store_id = ${store.id}
      returning id`;
    if (!rows.length) return { error: e.notFound };
  } else {
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from offers where store_id = ${store.id}`;
    if (n >= MAX_OFFERS) return { error: e.tooMany };
    await sql`
      insert into offers (store_id, kind, params, starts_at, ends_at)
      values (${store.id}, ${kind}, ${sql.json(params)}, ${startsAt}, ${endsAt})`;
  }
  revalidatePath("/dashboard/offers");
  return { ok: id ? t.saved : t.created, at: Date.now() };
}

/** Pause / turn on. Turning on needs Pro; pausing always works. */
export async function setOfferActive(form: FormData) {
  const { store, pro } = await gate();
  const id = String(form.get("id") ?? "");
  const active = form.get("active") === "1";
  if (!isUuid(id) || (active && !pro)) return;
  await sql`update offers set active = ${active} where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/offers");
}

/** Delete. Orders keep their own copy of what they got (orders.offers), so past orders never change. */
export async function deleteOffer(form: FormData) {
  const { store } = await gate();
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  await sql`delete from offers where id = ${id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/offers");
}

/** "اقتراح المنتجات بالسلة" on/off (stores.upsell_enabled). */
export async function setUpsell(form: FormData) {
  const { store, pro } = await gate();
  if (!pro) return;
  const on = form.get("on") === "1";
  await sql`update stores set upsell_enabled = ${on} where id = ${store.id}`;
  revalidatePath("/dashboard/offers");
}
