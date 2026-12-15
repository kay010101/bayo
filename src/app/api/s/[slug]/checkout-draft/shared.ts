// Helpers shared by the checkout-draft capture and restore routes (not a route itself).

export const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
/** Restore tokens: 32 hex characters (a uuid without dashes, made by the database). */
export const TOKEN = /^[a-f0-9]{32}$/;
/** Same cart limits as the order API and src/lib/cart.ts. */
export const MAX_LINES = 30;
export const MAX_QTY = 99;

/** Crawlers, link previews and scripted clients (same list as the view counter). */
export const BOT = /bot|crawl|spider|slurp|headless|lighthouse|pingdom|preview|facebookexternalhit|curl|wget|python|node-fetch|axios|go-http|java\//i;

export function clientIp(req: Request) {
  const h = req.headers;
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Best-effort per-instance limiter (serverless instances don't share memory; the work per call is small anyway). */
export function makeLimiter(windowMs: number, max: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    list.push(now);
    hits.set(key, list);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
    return list.length > max;
  };
}

/** Read a small JSON body sent as application/json or text/plain (navigator.sendBeacon). null when too big or not an object. */
export async function readSmallJson(req: Request, maxBytes: number): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) return null;
  const raw = await req.text().catch(() => "");
  if (!raw || raw.length > maxBytes) return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Trim, drop control characters (Postgres rejects NUL) and cap length. */
export const clean = (v: unknown, max: number) =>
  String(typeof v === "string" ? v : "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);

/** Option choices from the browser: at most 10 string pairs, short. */
export function cleanChoices(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 10))
    if (typeof val === "string") out[clean(k, 60)] = clean(val, 60);
  return out;
}

/** A stored draft line. Names and prices come from the products table when the draft is saved. */
export type DraftItem = { productId: string; name: string; price: number; qty: number; choices: Record<string, string> };
