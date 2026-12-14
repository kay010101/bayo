import sharp, { type OutputInfo } from "sharp";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";
import { getStoreBySlug, sql } from "@/lib/db";
import { normalizeIraqiPhone } from "@/lib/iraq";

// Public: the customer uploads the transfer receipt (screenshot) for one of their orders.
// Proof of ownership: the order ref + the phone the order was placed with (the browser that placed it has both;
// anyone else would have to know the customer's number). Images are sniffed, size-capped and re-encoded like /api/upload.

const MAX_BYTES = 12 * 1024 * 1024;
/** Decompression-bomb guard (same as /api/upload). */
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 12_000;
const ALLOWED = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);
/** Receipts are text: keep enough pixels to read amounts and transaction numbers. */
const OUT_SIDE = 1600;
/** Successful uploads per order, ever (a replaced receipt counts). */
const PER_ORDER_MAX = 5;
/** Receipts per store in 10 minutes (all orders together): a flood guard. */
const STORE_WINDOW_MIN = 10;
const STORE_WINDOW_MAX = 40;
/** Best-effort per-IP limit (each serverless instance has its own memory; the DB limits are the real guard). */
const IP_WINDOW_MS = 10 * 60_000;
const IP_MAX = 12;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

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
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

type Target = { id: string; store_id: string; phone: string; payment_method: string; payment_status: string; status: string; receipt_image_id: string | null };

class Refused extends Error {
  constructor(public response: Response) {
    super("refused");
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const fallback = messagesFor(DEFAULT_LOCALE).store.transfer.errors;

  // multipart only: a cross-site form can send it, but without the customer's phone it gets nowhere.
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) return json({ error: fallback.noFile }, 415);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 256 * 1024) return json({ error: fallback.tooBig }, 413);

  const store = await getStoreBySlug(slug);
  if (!store) return json({ error: fallback.notFound }, 404);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: fallback.noFile }, 400);
  }

  // Errors come back in the page's language when the store offers it, else in the store's default (same as the order API).
  const asked = String(form.get("locale") ?? "");
  const locale: Locale =
    isLocale(asked) && store.languages.includes(asked) ? asked : isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const t = messagesFor(locale).store.transfer.errors;

  if (ipLimited(`${clientIp(req)}|${store.id}`)) return json({ error: t.busy }, 429);

  const ref = String(form.get("ref") ?? "").trim().toUpperCase();
  const phone = normalizeIraqiPhone(String(form.get("phone") ?? "").slice(0, 40));
  if (!/^[A-Z0-9]{6}$/.test(ref)) return json({ error: t.notFound }, 404);
  if (!phone) return json({ error: t.phone, field: "phone" }, 403);

  const [order] = await sql<Target[]>`
    select id, store_id, phone, payment_method, payment_status, status, receipt_image_id
    from orders where store_id = ${store.id} and ref = ${ref}`;
  // Which refs exist is no secret (the order page is public by ref), so a clear "wrong phone" helps the customer who mistyped.
  if (!order) return json({ error: t.notFound }, 404);
  if (order.phone !== phone) return json({ error: t.phone, field: "phone" }, 403);
  if (order.payment_method !== "transfer" || order.payment_status !== "pending" || order.status === "cancelled")
    return json({ error: t.closed }, 409);

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return json({ error: t.noFile }, 400);
  if (file.size > MAX_BYTES) return json({ error: t.tooBig }, 413);

  // Cheap DB checks before decoding anything.
  const [{ mine, storeRecent }] = await sql<{ mine: number; storeRecent: number }[]>`
    select
      (select count(*)::int from order_events where order_id = ${order.id} and status = 'receipt') as mine,
      (select count(*)::int from order_events e join orders o on o.id = e.order_id
        where o.store_id = ${store.id} and e.status = 'receipt'
          and e.created_at > now() - make_interval(mins => ${STORE_WINDOW_MIN})) as "storeRecent"`;
  if (mine >= PER_ORDER_MAX) return json({ error: t.tooMany }, 429);
  if (storeRecent >= STORE_WINDOW_MAX) return json({ error: t.busy }, 429);

  const input = Buffer.from(await file.arrayBuffer());
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    // Header-only read: the pixel size is checked below before any decode.
    meta = await sharp(input, { limitInputPixels: false }).metadata();
  } catch {
    return json({ error: t.unreadable }, 422);
  }
  if (!meta.format || !ALLOWED.has(meta.format)) return json({ error: t.unreadable }, 415);
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (!w || !h) return json({ error: t.unreadable }, 422);
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) return json({ error: t.tooBig }, 413);

  let out: { data: Buffer; info: OutputInfo };
  try {
    // rotate() applies EXIF orientation; re-encoding to WebP drops all metadata (EXIF, GPS).
    out = await sharp(input, { limitInputPixels: MAX_PIXELS, animated: false, sequentialRead: true })
      .rotate()
      .resize(OUT_SIDE, OUT_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch (err) {
    console.error("receipt decode failed:", err instanceof Error ? err.message : "unknown");
    return json({ error: t.unreadable }, 422);
  }

  try {
    await sql.begin(async (tx) => {
      // Lock the order and re-check everything: two uploads at once (or the merchant confirming meanwhile) stay consistent.
      const [cur] = await tx<Target[]>`
        select id, store_id, phone, payment_method, payment_status, status, receipt_image_id
        from orders where id = ${order.id} for update`;
      if (!cur || cur.payment_method !== "transfer" || cur.payment_status !== "pending" || cur.status === "cancelled")
        throw new Refused(json({ error: t.closed }, 409));
      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from order_events where order_id = ${cur.id} and status = 'receipt'`;
      if (n >= PER_ORDER_MAX) throw new Refused(json({ error: t.tooMany }, 429));
      const [img] = await tx<{ id: string }[]>`
        insert into images (store_id, data, mime, width, height)
        values (${cur.store_id}, ${out.data}, ${"image/webp"}, ${out.info.width}, ${out.info.height})
        returning id`;
      await tx`update orders set receipt_image_id = ${img.id} where id = ${cur.id}`;
      // Counts uploads per order (the status timeline only reads its own steps, so this row doesn't show there).
      await tx`insert into order_events (order_id, status) values (${cur.id}, 'receipt')`;
      // A replaced receipt is not kept.
      if (cur.receipt_image_id) await tx`delete from images where id = ${cur.receipt_image_id} and store_id = ${cur.store_id}`;
    });
  } catch (e) {
    if (e instanceof Refused) return e.response;
    console.error("receipt save failed:", e instanceof Error ? e.message : "unknown");
    return json({ error: t.failed }, 500);
  }
  return json({ ok: true });
}
