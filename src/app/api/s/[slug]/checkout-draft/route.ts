import { isLocale } from "@/i18n/config";
import { getStoreBySlug, isUuid, sql, type ProductOption } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { storeAccess } from "@/lib/platform";
import { BOT, MAX_LINES, MAX_QTY, SLUG, clean, cleanChoices, clientIp, makeLimiter, readSmallJson, type DraftItem } from "./shared";

/**
 * Abandoned-checkout capture. The cart page's useCheckoutCapture hook posts here (debounced, on blur of the name /
 * phone / governorate fields, and when the tab is hidden) once the shopper has typed a valid Iraqi phone:
 *
 *   {"phone": "0770…", "name": "…", "governorate": "بغداد", "locale": "ar",
 *    "items": [{"productId": "<uuid>", "choices": {"اللون": "أحمر"}, "qty": 2, "price": 15000}], "subtotal": 30000}
 *
 * One open draft per (store, phone) is upserted into checkout_drafts. Names and prices are taken from the products
 * table (the browser's copy is only a hint), and the subtotal is recomputed. Placing an order settles the draft in a
 * database trigger (orders_settle_checkout_draft), so the order API is untouched. Captured on every plan: Basic stores
 * see the count and value as a teaser on /dashboard/carts; the names and phones are only shown on Pro / trial.
 *
 * Always answers 204 with no body: it must never slow down or break the checkout, and it gives nothing away.
 */

const MAX_BODY = 8 * 1024;
const limited = makeLimiter(10 * 60_000, 30);
/** An order from this phone this recently means the checkout went through: a late capture must not re-open it. */
const RECENT_ORDER_MIN = 30;

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

type Row = { id: string; name: string; price: number; options: ProductOption[] };

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await ctx.params;
    if (!SLUG.test(slug)) return done();
    const ua = req.headers.get("user-agent") ?? "";
    if (!ua || BOT.test(ua)) return done();

    const b = await readSmallJson(req, MAX_BODY);
    if (!b) return done();
    const phone = normalizeIraqiPhone(clean(b.phone, 40));
    if (!phone) return done();

    const store = await getStoreBySlug(slug);
    // Closed stores (suspended, trial or plan over) take no orders, so there is nothing to recover.
    if (!store || storeAccess(store).state !== "open") return done();
    if (limited(`${clientIp(req)}|${store.id}`)) return done();

    const name = clean(b.name, 80);
    const govIn = clean(b.governorate, 40);
    const governorate = (GOVERNORATES as readonly string[]).includes(govIn) ? govIn : "";
    const locale = isLocale(b.locale) && store.languages.includes(b.locale) ? b.locale : store.default_lang;

    // ---- lines: shape and limits; merged per product + choices
    if (!Array.isArray(b.items) || !b.items.length) return done();
    const wanted: { productId: string; qty: number; choices: Record<string, string> }[] = [];
    for (const it of b.items.slice(0, MAX_LINES)) {
      if (!it || typeof it !== "object") continue;
      const x = it as { productId?: unknown; qty?: unknown; choices?: unknown };
      if (!isUuid(x.productId)) continue;
      const qty = Math.floor(Number(x.qty));
      if (!Number.isFinite(qty) || qty < 1) continue;
      wanted.push({ productId: x.productId.toLowerCase(), qty: Math.min(MAX_QTY, qty), choices: cleanChoices(x.choices) });
    }
    if (!wanted.length) return done();

    // Only what this store sells now; names and prices from the database.
    const ids = [...new Set(wanted.map((w) => w.productId))];
    const products = await sql<Row[]>`
      select id, name, price, options from products
      where store_id = ${store.id} and is_visible and not is_draft and id = any(${ids}::uuid[])`;
    const byId = new Map(products.map((p) => [p.id, p]));
    const merged = new Map<string, DraftItem>();
    for (const w of wanted) {
      const p = byId.get(w.productId);
      if (!p) continue;
      // Keep only real options, in the product's own order (the cart builds its line keys the same way).
      const choices: Record<string, string> = {};
      for (const o of Array.isArray(p.options) ? p.options : [])
        if (o && typeof o.name === "string" && Array.isArray(o.values) && o.values.includes(w.choices[o.name])) choices[o.name] = w.choices[o.name];
      const key = p.id + JSON.stringify(choices);
      const prev = merged.get(key);
      if (prev) prev.qty = Math.min(MAX_QTY, prev.qty + w.qty);
      else merged.set(key, { productId: p.id, name: p.name, price: p.price, qty: w.qty, choices });
    }
    const items = [...merged.values()];
    if (!items.length) return done();
    const subtotal = Math.min(1_000_000_000, items.reduce((s, i) => s + i.price * i.qty, 0));

    // Blocked numbers and checkouts that just went through are not abandoned carts.
    const [skip] = await sql<{ skip: boolean }[]>`
      select exists (select 1 from blocked_phones where store_id = ${store.id} and phone = ${phone})
          or exists (select 1 from orders where store_id = ${store.id} and phone = ${phone}
                     and created_at > now() - make_interval(mins => ${RECENT_ORDER_MIN})) as skip`;
    if (skip?.skip) return done();

    // Upsert the open draft. created_at stays (it dates the abandonment); updated_at is the last activity.
    await sql`
      insert into checkout_drafts (store_id, phone, name, governorate, items, subtotal, locale)
      values (${store.id}, ${phone}, ${name}, ${governorate}, ${sql.json(items)}, ${subtotal}, ${locale})
      on conflict (store_id, phone) where recovered_order_id is null do update set
        name = case when excluded.name <> '' then excluded.name else checkout_drafts.name end,
        governorate = case when excluded.governorate <> '' then excluded.governorate else checkout_drafts.governorate end,
        items = excluded.items, subtotal = excluded.subtotal, locale = excluded.locale, updated_at = now()`;

    // Housekeeping: drafts are kept 30 days at most (a small batch per call, any store).
    await sql`
      delete from checkout_drafts where id in (
        select id from checkout_drafts where updated_at < now() - interval '30 days' limit 100)`;
  } catch {
    // Capture is best effort.
  }
  return done();
}
