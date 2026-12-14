"use server";

import { headers } from "next/headers";
import { getI18n } from "@/i18n/server";
import { sql, type Order } from "@/lib/db";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { loadStore, storeI18n } from "../store";

/** What the track page may show: no name, phone, address or items. */
export type TrackedOrder = { ref: string; at: string; total: number; status: Order["status"] };
export type LookupState = { orders: TrackedOrder[]; error?: undefined } | { error: string; orders?: undefined } | null;

const DAYS = 90;
const MAX_ROWS = 10;
const WINDOW_MS = 10 * 60_000;
const IP_MAX = 20; // lookups per IP per 10 minutes
const PHONE_MAX = 8; // lookups of one number at one store per 10 minutes

// Best-effort, per server instance. Enough to make walking through phone numbers slow; the page only
// ever shows ref, date, total and status (no personal data), so a determined scraper learns little.
const hits = new Map<string, number[]>();
function limited(key: string, max: number) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > max;
}

async function clientIp() {
  const h = await headers();
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

const toTracked = (r: { ref: string; created_at: Date; total: number; status: Order["status"] }): TrackedOrder => ({
  ref: r.ref,
  at: r.created_at.toISOString(),
  total: r.total,
  status: r.status,
});

/** The customer's recent orders at this store, by the phone number they ordered with. */
export async function lookupOrders(slug: string, _prev: LookupState, form: FormData): Promise<LookupState> {
  const store = await loadStore(String(slug));
  if (!store) return { error: (await getI18n()).m.store.api.notFound };
  const { m } = await storeI18n(store);
  const t = m.store.track;

  const phone = normalizeIraqiPhone(String(form.get("phone") ?? "").slice(0, 40));
  if (!phone) return { error: t.badPhone };
  if (limited(`ip|${await clientIp()}`, IP_MAX) || limited(`ph|${store.id}|${phone}`, PHONE_MAX)) return { error: t.tooMany };

  try {
    const rows = await sql<{ ref: string; created_at: Date; total: number; status: Order["status"] }[]>`
      select ref, created_at, total, status from orders
      where store_id = ${store.id} and phone = ${phone} and created_at > now() - make_interval(days => ${DAYS})
      order by created_at desc limit ${MAX_ROWS}`;
    return { orders: rows.map(toTracked) };
  } catch {
    return { error: t.failed };
  }
}

/**
 * Status of orders this browser remembers placing (refs from localStorage). The order page already shows the
 * same facts to anyone with the ref, so this needs no phone number.
 */
export async function ordersByRef(slug: string, refs: string[]): Promise<TrackedOrder[]> {
  const want = [...new Set((Array.isArray(refs) ? refs : []).filter((r) => typeof r === "string" && /^[A-Z0-9]{6}$/.test(r)))].slice(0, 20);
  if (!want.length) return [];
  const store = await loadStore(String(slug));
  if (!store) return [];
  if (limited(`ref|${await clientIp()}`, 60)) return [];
  const rows = await sql<{ ref: string; created_at: Date; total: number; status: Order["status"] }[]>`
    select ref, created_at, total, status from orders
    where store_id = ${store.id} and ref = any(${want}::text[])
    order by created_at desc`;
  return rows.map(toTracked);
}
