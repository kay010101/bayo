import { createHmac } from "node:crypto";
import { customAlphabet } from "nanoid";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { f, money, num } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { planFeatures } from "@/lib/plan";
import { storeAccess } from "@/lib/platform";
import { appSecret, decryptSecret } from "@/lib/auth";
import { getStoreBySlug, isUuid, sql, type OrderItem, type Product, type Store } from "@/lib/db";
import { GOVERNORATES, normalizeIraqiPhone } from "@/lib/iraq";
import { createWaylLink } from "@/lib/wayl";
import { isBlocked } from "@/lib/order-hooks/blocklist";
import { redeemCoupon } from "@/lib/order-hooks/coupons";
import { applyOffers, describeOffer, type Offer } from "@/lib/order-hooks/offers";
import { notifyNewOrder } from "@/lib/order-hooks/notify";
import { reserveStock } from "@/lib/order-hooks/stock";

const REF_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // 32 symbols
const newRef = customAlphabet(REF_ALPHABET, 6);

// Limits (the cart in src/lib/cart.ts uses the same MAX_LINES / MAX_QTY).
const MAX_BODY = 32 * 1024;
const MAX_LINES = 30;
const MAX_QTY = 99;
const MAX_UNITS = 300;
const MAX_TOTAL = 1_000_000_000; // IQD; keeps every sum far below Postgres int4
// Rate limits: per phone per store (database, survives stateless functions) and per IP (best effort, per instance).
const PHONE_WINDOW_MIN = 10;
const PHONE_MAX = 5;
const STORE_PER_MIN_MAX = 60;
const IP_WINDOW_MS = 10 * 60_000;
const IP_MAX = 10;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const bad = (error: string, field?: string, status = 400) => json({ error, field }, status);

type Body = {
  name?: unknown;
  phone?: unknown;
  governorate?: unknown;
  address?: unknown;
  note?: unknown;
  website?: unknown;
  method?: unknown;
  /** The language the checkout was shown in; error messages come back in it. */
  locale?: unknown;
  /** Random id the checkout makes once per attempt; a resubmit with the same nonce returns the same order. */
  nonce?: unknown;
  items?: unknown;
  /** أقرب نقطة دالة: a landmark near the address. */
  landmark?: unknown;
  coupon?: unknown;
};

/** Trim, drop control characters (Postgres rejects NUL) and cap length. */
const clean = (v: unknown, max: number) =>
  String(typeof v === "string" ? v : "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

// ---- best-effort in-memory IP limiter (each serverless instance has its own; the DB check is the real guard)
const hits = new Map<string, number[]>();
function ipLimited(key: string) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < IP_WINDOW_MS)) hits.delete(k);
  return list.length > IP_MAX;
}
function clientIp(req: Request) {
  const h = req.headers;
  return (
    h.get("x-nf-client-connection-ip") ??
    h.get("x-real-ip") ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/** Deterministic ref for (store, phone, nonce): a double submit maps to the same ref. Keyed with APP_SECRET so it can't be guessed. */
function refFromNonce(storeId: string, phone: string, nonce: string) {
  const mac = createHmac("sha256", appSecret()).update(`order:${storeId}:${phone}:${nonce}`).digest();
  let out = "";
  for (let i = 0; i < 6; i++) out += REF_ALPHABET[mac[i] % 32];
  return out;
}

type Existing = { ref: string; store_id: string; phone: string; payment_method: string; payment_status: string; wayl_url: string | null; fresh: boolean };
const replay = (o: Existing) =>
  json(o.payment_method === "wayl" && o.payment_status === "pending" && o.wayl_url ? { ref: o.ref, payUrl: o.wayl_url } : { ref: o.ref });

async function findByRef(ref: string) {
  const [o] = await sql<Existing[]>`
    select ref, store_id, phone, payment_method, payment_status, wayl_url, created_at > now() - interval '1 day' as fresh
    from orders where ref = ${ref}`;
  return o ?? null;
}

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const fallback = messagesFor(DEFAULT_LOCALE).store.api;

  // JSON only: a cross-site HTML form can't send it without a CORS preflight, which we never allow.
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return bad(fallback.emptyCart, undefined, 415);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return bad(fallback.cartTooBig, undefined, 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY) return bad(fallback.cartTooBig, undefined, 413);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const b: Body = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Body) : {};
  const askedLocale = typeof b.locale === "string" ? b.locale : "";

  const store = await getStoreBySlug(slug);
  if (!store) return bad(messagesFor(isLocale(askedLocale) ? askedLocale : DEFAULT_LOCALE).store.api.notFound, undefined, 404);

  // Errors come back in the checkout's language when the store offers it, else in the store's default.
  const locale: Locale =
    isLocale(askedLocale) && store.languages.includes(askedLocale)
      ? askedLocale
      : isLocale(store.default_lang)
        ? store.default_lang
        : DEFAULT_LOCALE;
  const { common, store: { api: t, offers: tOffers, track: tTrack } } = messagesFor(locale);
  const govName = (g: string) => common.governorates[g] ?? g;

  if (storeAccess(store).state !== "open") return bad(t.paused, undefined, 403);
  if (b.website) return json({ ref: "OK" }); // honeypot: pretend success for bots
  if (ipLimited(`${clientIp(req)}|${store.id}`)) return bad(t.tooMany, undefined, 429);

  const name = clean(b.name, 80);
  const phone = normalizeIraqiPhone(clean(b.phone, 40));
  const governorate = clean(b.governorate, 40);
  const address = clean(b.address, 300);
  const note = clean(b.note, 300);
  const landmark = clean(b.landmark, 120);
  const couponCode = clean(b.coupon, 40);
  const method = b.method === "wayl" ? "wayl" : b.method === "transfer" ? "transfer" : "cod";
  const nonce = typeof b.nonce === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(b.nonce) ? b.nonce : null;

  if (name.length < 2) return bad(t.name, "name");
  if (!phone) return bad(t.phone, "phone");
  if (!(GOVERNORATES as readonly string[]).includes(governorate)) return bad(t.governorate, "governorate");
  if (address.length < 4) return bad(t.address, "address");
  if (method === "cod" && !store.cod_enabled) return bad(t.codOff);
  if (method === "wayl" && !(store.wayl_enabled && store.wayl_token_enc)) return bad(t.onlineOff);
  if (method === "transfer" && !(store.transfer_enabled && store.transfer_accounts.length)) return bad(t.onlineOff);
  if (await isBlocked(store.id, phone)) return bad(t.blocked, undefined, 403);

  // Same checkout submitted twice (double tap, retry after a timeout): hand back the first order.
  const nonceRef = nonce ? refFromNonce(store.id, phone, nonce) : null;
  if (nonceRef) {
    const prev = await findByRef(nonceRef);
    if (prev && prev.store_id === store.id && prev.phone === phone && prev.fresh) return replay(prev);
  }

  // ---- items: shape, limits, merge duplicates
  if (!Array.isArray(b.items) || !b.items.length) return bad(t.emptyCart);
  if (b.items.length > MAX_LINES) return bad(t.cartTooBig);
  const wanted = new Map<string, { productId: string; qty: number; choices: Record<string, string> }>();
  for (const it of b.items as unknown[]) {
    if (!it || typeof it !== "object") continue;
    const x = it as { productId?: unknown; qty?: unknown; choices?: unknown };
    if (!isUuid(x.productId)) continue;
    const qty = Math.floor(Number(x.qty));
    if (!Number.isFinite(qty) || qty < 1) continue;
    if (qty > MAX_QTY) return bad(t.cartTooBig);
    const choices: Record<string, string> = {};
    if (x.choices && typeof x.choices === "object" && !Array.isArray(x.choices))
      for (const [k, v] of Object.entries(x.choices as Record<string, unknown>).slice(0, 10))
        if (typeof v === "string") choices[k.slice(0, 60)] = v.slice(0, 60);
    const key = x.productId + JSON.stringify(Object.entries(choices).sort(([a], [b2]) => a.localeCompare(b2)));
    const prev = wanted.get(key);
    if (prev) {
      prev.qty += qty;
      if (prev.qty > MAX_QTY) return bad(t.cartTooBig);
    } else wanted.set(key, { productId: x.productId, qty, choices });
  }
  const reqItems = [...wanted.values()];
  if (!reqItems.length) return bad(t.emptyCart);
  if (reqItems.reduce((a, i) => a + i.qty, 0) > MAX_UNITS) return bad(t.cartTooBig);

  // ---- rate limits in the database (Netlify functions keep no memory between calls)
  const [{ byPhone, byStore }] = await sql<{ byPhone: number; byStore: number }[]>`
    select count(*) filter (where phone = ${phone} and created_at > now() - make_interval(mins => ${PHONE_WINDOW_MIN}))::int as "byPhone",
           count(*) filter (where created_at > now() - interval '1 minute')::int as "byStore"
    from orders where store_id = ${store.id} and created_at > now() - make_interval(mins => ${PHONE_WINDOW_MIN})`;
  if (byPhone >= PHONE_MAX || byStore >= STORE_PER_MIN_MAX) return bad(t.tooMany, undefined, 429);

  const [zone] = await sql<{ fee: number }[]>`
    select fee from delivery_zones where store_id = ${store.id} and governorate = ${governorate} and enabled`;
  if (!zone) return bad(f(t.noDelivery, { gov: govName(governorate) }), "governorate");

  // Prices always come from the database, never from the browser.
  const products = await sql<Product[]>`
    select * from products where store_id = ${store.id} and is_visible and not is_draft and id = any(${reqItems.map((i) => i.productId)}::uuid[])`;
  const items: OrderItem[] = [];
  for (const ri of reqItems) {
    const p = products.find((x) => x.id === ri.productId);
    if (!p || !Number.isInteger(p.price) || p.price < 0) return bad(t.unavailable);
    const choices: Record<string, string> = {};
    for (const o of Array.isArray(p.options) ? p.options : []) {
      const v = Object.hasOwn(ri.choices, o.name) ? ri.choices[o.name] : undefined;
      if (!v || !Array.isArray(o.values) || !o.values.includes(v)) return bad(f(t.chooseOption, { option: o.name, product: p.name }));
      choices[o.name] = v;
    }
    items.push({ productId: p.id, name: p.name, price: p.price, qty: ri.qty, choices, image: p.images[0] ?? null });
  }
  const subtotal = items.reduce((a, i) => a + i.price * i.qty, 0);
  if (!Number.isSafeInteger(subtotal) || subtotal + zone.fee > MAX_TOTAL) return bad(t.cartTooBig);

  // Automatic offers (Pro / trial only; a Basic store's offers stay in the database but don't apply). Same function the
  // checkout previews with. Offers come first; the coupon (below) is then taken off what is left of the subtotal.
  const offerRows = planFeatures(store).autoOffers
    ? await sql<Offer[]>`
        select id, kind, active, starts_at, ends_at, params, created_at from offers
        where store_id = ${store.id} and active and (ends_at is null or ends_at > now())`
    : [];
  const offers = applyOffers(store, items, subtotal, zone.fee, offerRows, {
    describe: (o) => describeOffer(tOffers.labels, o, locale),
  });
  const fee = offers.deliveryFee;
  const afterOffers = subtotal - offers.discount;
  let total = afterOffers + fee;

  // Without a nonce (old checkout), still catch an identical order from the same phone within 2 minutes.
  if (!nonceRef) {
    const [dup] = await sql<Existing[]>`
      select ref, store_id, phone, payment_method, payment_status, wayl_url, true as fresh from orders
      where store_id = ${store.id} and phone = ${phone} and total = ${total} and payment_method = ${method}
        and items = ${sql.json(items)} and created_at > now() - interval '2 minutes'
      order by created_at desc limit 1`;
    if (dup) return replay(dup);
  }

  // ---- insert (deterministic ref for a nonce, else random; retry on the rare ref collision).
  // Coupon use and stock come out in the same transaction, so a failed order changes neither.
  let ref = "";
  let orderId = "";
  let discount = 0;
  class Refused extends Error {
    constructor(public response: Response) {
      super("refused");
    }
  }
  for (let attempt = 0; attempt < 4 && !orderId; attempt++) {
    ref = attempt === 0 && nonceRef ? nonceRef : newRef();
    try {
      await sql.begin(async (tx) => {
        let code: string | null = null;
        let couponOff = 0;
        if (couponCode) {
          const c = await redeemCoupon(tx, store.id, couponCode, afterOffers);
          if (!c.ok) {
            const msg =
              c.reason === "expired" ? t.couponExpired
              : c.reason === "used_up" ? t.couponUsedUp
              : c.reason === "min_subtotal"
                ? // The minimum counts after automatic offers: say so when offers lowered the amount.
                  offers.discount > 0
                  ? f(t.couponMinAfterOffers, { min: money(c.min ?? 0, locale), amount: money(afterOffers, locale) })
                  : f(t.couponMin, { min: money(c.min ?? 0, locale) })
              : t.couponInvalid;
            throw new Refused(bad(msg, "coupon"));
          }
          code = c.code;
          couponOff = Math.min(c.discount, afterOffers);
        }
        discount = offers.discount + couponOff;
        const stock = await reserveStock(tx, store.id, items);
        if (!stock.ok)
          throw new Refused(
            bad(stock.left > 0 ? f(t.outOfStock, { product: stock.productName, left: num(stock.left, locale) }) : f(t.soldOutItem, { product: stock.productName })),
          );
        // orders.discount = offers + coupon; orders.delivery_fee is after free delivery; orders.offers keeps what applied.
        total = subtotal - discount + fee;
        const [row] = await tx<{ id: string }[]>`
          insert into orders (store_id, ref, customer_name, phone, governorate, address, landmark, note, items, subtotal, delivery_fee,
                              discount, coupon_code, total, payment_method, payment_status, offers)
          values (${store.id}, ${ref}, ${name}, ${phone}, ${governorate}, ${address}, ${landmark}, ${note}, ${tx.json(items)}, ${subtotal},
                  ${fee}, ${discount}, ${code}, ${total}, ${method}, ${method === "cod" ? "unpaid" : "pending"},
                  ${tx.json(offers.applied)})
          returning id`;
        orderId = row.id;
      });
    } catch (e) {
      if (e instanceof Refused) return e.response;
      orderId = "";
      if (!isUniqueViolation(e)) throw e;
      if (attempt === 0 && nonceRef) {
        // A parallel submit of the same checkout won the race: return its order.
        const prev = await findByRef(nonceRef);
        if (prev && prev.store_id === store.id && prev.phone === phone && prev.fresh) return replay(prev);
      }
    }
  }
  if (!orderId) return bad(t.unavailable, undefined, 503);

  // Alerts (Telegram etc.) never block or fail the order.
  void notifyNewOrder(store, { id: orderId, ref, customer_name: name, phone, governorate, total, items, payment_method: method }).catch(() => {});

  if (method === "wayl")
    return startWayl(req, store, slug, orderId, ref, total, items, fee, f(t.waylDelivery, { gov: govName(governorate) }), t.waylFailed, {
      amount: discount,
      label: tTrack.discount,
    });
  return json({ ref });
}

async function startWayl(
  req: Request,
  store: Store,
  slug: string,
  orderId: string,
  ref: string,
  total: number,
  items: OrderItem[],
  fee: number,
  deliveryLabel: string,
  failedTemplate: string,
  discount: { amount: number; label: string },
) {
  const base = process.env.APP_URL || new URL(req.url).origin;
  let token: string;
  try {
    token = decryptSecret(store.wayl_token_enc!);
  } catch {
    console.error("wayl token could not be decrypted for store", store.id);
    await sql`update orders set payment_status = 'failed' where id = ${orderId}`;
    return bad(f(failedTemplate, { error: "Wayl token" }), undefined, 502);
  }
  const link = await createWaylLink({
    token,
    env: store.wayl_env,
    referenceId: ref,
    total,
    lineItem: [
      ...items.map((i) => ({ label: `${i.name} × ${i.qty}`, amount: i.price * i.qty, type: "increase" as const })),
      { label: deliveryLabel, amount: fee, type: "increase" as const },
      // Offers + coupon: the lines add up to the total Wayl charges.
      ...(discount.amount > 0 ? [{ label: discount.label, amount: discount.amount, type: "decrease" as const }] : []),
    ],
    webhookUrl: `${base}/api/wayl/webhook/${store.id}`,
    webhookSecret: store.wayl_webhook_secret,
    redirectionUrl: `${base}/s/${slug}/order/${ref}`,
  });
  if ("error" in link) {
    await sql`update orders set payment_status = 'failed' where id = ${orderId}`;
    return bad(f(failedTemplate, { error: link.error }), undefined, 502);
  }
  await sql`update orders set wayl_url = ${link.url} where id = ${orderId}`;
  return json({ ref, payUrl: link.url });
}
