import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { f, money } from "@/i18n/format";
import { messagesFor } from "@/i18n/messages";
import { sql } from "@/lib/db";
import { couponDiscount, normalizeCouponCode } from "@/lib/order-hooks/coupons";

/**
 * Coupon preview for the checkout's "Apply" button. Read-only: it never counts a use (the order API does that inside
 * the order transaction, with the same rules). Answers the discount for the given subtotal plus the coupon's rule
 * (kind, value, minimum), so the checkout can follow quantity changes without asking again.
 *
 * Body: {"code": "EID10", "subtotal": 50000, "locale": "ar", "afterOffers": true}. subtotal is after automatic offers;
 * afterOffers says offers lowered it (the "minimum" message then says the minimum counts after offers).
 * OK:   {"ok": true, "code": "EID10", "kind": "percent", "value": 10, "min": 0, "discount": 5000}
 * No:   {"ok": false, "error": "<message in the checkout's language>"}
 */

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_BODY = 1024;
// Best-effort per-instance limit so codes can't be guessed by brute force (the order API has its own limits).
const WINDOW_MS = 10 * 60_000;
const MAX_TRIES = 20;
const hits = new Map<string, number[]>();
function limited(key: string) {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW_MS)) hits.delete(k);
  return list.length > MAX_TRIES;
}
function clientIp(req: Request) {
  const h = req.headers;
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Row = { code: string; kind: "percent" | "fixed"; value: number; min_subtotal: number; max_uses: number | null; used: number; expired: boolean };

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return json({ ok: false }, 413);
  const raw = await req.text().catch(() => "");
  if (raw.length > MAX_BODY) return json({ ok: false }, 413);
  let b: { code?: unknown; subtotal?: unknown; locale?: unknown; afterOffers?: unknown } = {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) b = parsed;
  } catch {
    /* empty body */
  }

  if (!SLUG.test(slug)) return json({ ok: false }, 404);
  const [store] = await sql<{ id: string; languages: string[]; default_lang: string }[]>`
    select id, languages, default_lang from stores where slug = ${slug} limit 1`;
  if (!store) return json({ ok: false }, 404);

  const asked = typeof b.locale === "string" ? b.locale : "";
  const locale: Locale =
    isLocale(asked) && store.languages.includes(asked) ? asked : isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const t = messagesFor(locale).store.api;

  if (limited(`${clientIp(req)}|${store.id}`)) return json({ ok: false, error: t.tooMany }, 429);

  const code = normalizeCouponCode(b.code);
  const subtotal = Math.max(0, Math.floor(Number(b.subtotal) || 0));
  if (!code) return json({ ok: false, error: t.couponInvalid });

  // Same checks as redeemCoupon (src/lib/order-hooks/coupons.ts), without the row lock and without counting a use.
  const [c] = await sql<Row[]>`
    select code, kind, value, min_subtotal, max_uses, used,
           (expires_at is not null and expires_at <= now()) as expired
    from coupons
    where store_id = ${store.id} and code = ${code} and active`;
  if (!c) return json({ ok: false, error: t.couponInvalid });
  if (c.expired) return json({ ok: false, error: t.couponExpired });
  if (c.max_uses != null && c.used >= c.max_uses) return json({ ok: false, error: t.couponUsedUp });
  if (subtotal < c.min_subtotal) {
    // `subtotal` is what is left after automatic offers; when offers lowered it, the message says the minimum counts after them.
    const error =
      b.afterOffers === true
        ? f(t.couponMinAfterOffers, { min: money(c.min_subtotal, locale), amount: money(subtotal, locale) })
        : f(t.couponMin, { min: money(c.min_subtotal, locale) });
    return json({ ok: false, error, min: c.min_subtotal });
  }

  return json({ ok: true, code: c.code, kind: c.kind, value: c.value, min: c.min_subtotal, discount: couponDiscount(c.kind, c.value, subtotal) });
}
