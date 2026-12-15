import sharp, { type OutputInfo } from "sharp";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { messagesFor } from "@/i18n/messages";
import { getStoreBySlug, isUuid, sql, type Order } from "@/lib/db";
import { normalizeIraqiPhone } from "@/lib/iraq";
import { charLength, cleanText, REVIEW_AUTHOR_MAX, REVIEW_BODY_MAX } from "@/lib/reviews";

// Public: a customer reviews one product of one of their DELIVERED orders.
// Proof of purchase: the order ref + the phone the order was placed with (same as the transfer receipt upload).
// One review per product per order (unique (order_id, product_id)). Every review starts 'pending': the merchant publishes it.
// The optional photo is sniffed, size-capped and re-encoded like /api/upload (EXIF/GPS dropped).

const MAX_BYTES = 12 * 1024 * 1024;
/** Decompression-bomb guard (same as /api/upload). */
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 12_000;
const ALLOWED = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);
const OUT_SIDE = 1400;
/** Reviews per store in 10 minutes (all orders together): a flood guard. */
const STORE_WINDOW_MIN = 10;
const STORE_WINDOW_MAX = 60;
/** Best-effort per-IP limit (each serverless instance has its own memory; the DB limits are the real guard). */
const IP_WINDOW_MS = 10 * 60_000;
const IP_MAX = 20;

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

const isUniqueViolation = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";

type Target = Pick<Order, "id" | "store_id" | "phone" | "status" | "items" | "customer_name">;

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const fallback = messagesFor(DEFAULT_LOCALE).store.reviews.errors;

  // multipart only: a cross-site form can send it, but without the customer's phone it gets nowhere.
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/form-data")) return json({ error: fallback.failed }, 415);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 256 * 1024) return json({ error: fallback.tooBig }, 413);

  const store = await getStoreBySlug(slug);
  if (!store) return json({ error: fallback.notFound }, 404);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: fallback.failed }, 400);
  }

  // Errors come back in the page's language when the store offers it, else in the store's default (same as the order API).
  const asked = String(form.get("locale") ?? "");
  const locale: Locale =
    isLocale(asked) && store.languages.includes(asked) ? asked : isLocale(store.default_lang) ? store.default_lang : DEFAULT_LOCALE;
  const { reviews: tr, api } = messagesFor(locale).store;
  const t = tr.errors;

  if (ipLimited(`${clientIp(req)}|${store.id}`)) return json({ error: t.busy }, 429);

  const ref = String(form.get("ref") ?? "").trim().toUpperCase();
  const phone = normalizeIraqiPhone(String(form.get("phone") ?? "").slice(0, 40));
  const productId = String(form.get("productId") ?? "");
  const rating = Number(form.get("rating"));
  if (!/^[A-Z0-9]{6}$/.test(ref)) return json({ error: t.notFound }, 404);
  if (!phone) return json({ error: api.phone, field: "phone" }, 400);
  if (!isUuid(productId)) return json({ error: t.notInOrder }, 400);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: t.rating, field: "rating" }, 400);

  const body = cleanText(String(form.get("body") ?? "").slice(0, REVIEW_BODY_MAX * 4), { multiline: true });
  if (charLength(body) > REVIEW_BODY_MAX) return json({ error: t.tooLong, field: "body" }, 400);
  let author = [...cleanText(String(form.get("author") ?? "").slice(0, 200), { multiline: false })].slice(0, REVIEW_AUTHOR_MAX).join("");

  const [order] = await sql<Target[]>`
    select id, store_id, phone, status, items, customer_name from orders where store_id = ${store.id} and ref = ${ref}`;
  // Which refs exist is no secret (the order page is public by ref), so a clear "wrong phone" helps the customer who mistyped.
  if (!order) return json({ error: t.notFound }, 404);
  if (order.phone !== phone) return json({ error: t.phone, field: "phone" }, 403);
  if (order.status !== "delivered") return json({ error: t.notDelivered }, 409);
  if (!order.items.some((i) => i.productId === productId)) return json({ error: t.notInOrder }, 400);
  // No name typed: the first name the order was placed with.
  if (!author) author = [...cleanText(order.customer_name.split(/\s+/)[0] ?? "", { multiline: false })].slice(0, REVIEW_AUTHOR_MAX).join("");

  // Cheap DB checks before decoding anything.
  const [{ hasProduct, already, storeRecent }] = await sql<{ hasProduct: boolean; already: boolean; storeRecent: number }[]>`
    select
      exists(select 1 from products where id = ${productId} and store_id = ${store.id}) as "hasProduct",
      exists(select 1 from reviews where order_id = ${order.id} and product_id = ${productId}) as already,
      (select count(*)::int from reviews where store_id = ${store.id}
        and created_at > now() - make_interval(mins => ${STORE_WINDOW_MIN})) as "storeRecent"`;
  if (!hasProduct) return json({ error: t.unavailable }, 410);
  if (already) return json({ error: t.already, already: true }, 409);
  if (storeRecent >= STORE_WINDOW_MAX) return json({ error: t.busy }, 429);

  let photo: { data: Buffer; info: OutputInfo } | null = null;
  const file = form.get("photo");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_BYTES) return json({ error: t.tooBig }, 413);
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
    try {
      // rotate() applies EXIF orientation; re-encoding to WebP drops all metadata (EXIF, GPS).
      photo = await sharp(input, { limitInputPixels: MAX_PIXELS, animated: false, sequentialRead: true })
        .rotate()
        .resize(OUT_SIDE, OUT_SIDE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
    } catch (err) {
      console.error("review photo decode failed:", err instanceof Error ? err.message : "unknown");
      return json({ error: t.unreadable }, 422);
    }
  }

  try {
    await sql.begin(async (tx) => {
      let imageId: string | null = null;
      if (photo) {
        const [img] = await tx<{ id: string }[]>`
          insert into images (store_id, data, mime, width, height)
          values (${store.id}, ${photo.data}, ${"image/webp"}, ${photo.info.width}, ${photo.info.height})
          returning id`;
        imageId = img.id;
      }
      // The unique (order_id, product_id) index settles two submits at once; the photo rolls back with it.
      await tx`
        insert into reviews (store_id, product_id, order_id, rating, body, image_id, author, status)
        values (${store.id}, ${productId}, ${order.id}, ${rating}, ${body}, ${imageId}, ${author}, 'pending')`;
    });
  } catch (e) {
    if (isUniqueViolation(e)) return json({ error: t.already, already: true }, 409);
    console.error("review save failed:", e instanceof Error ? e.message : "unknown");
    return json({ error: t.failed }, 500);
  }
  return json({ ok: true });
}
