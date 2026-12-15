import sharp from "sharp";
import { isUuid, sql } from "@/lib/db";
import { getMerchant } from "@/lib/auth";

// Product, logo and cover images are public by design (any store's id is fine): ids are random UUIDs.
const SAFE_TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/gif", "image/avif"]);
// Widths the storefront asks for (src/lib/img.ts IMG_WIDTHS). Anything else gets the original.
const WIDTHS = new Set([160, 320, 480, 640, 960, 1400]);

const notFound = () =>
  new Response("not found", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

async function variant(id: string, w: number): Promise<Buffer | null> {
  const [hit] = await sql<{ data: Buffer }[]>`select data from image_variants where image_id = ${id} and w = ${w}`;
  if (hit) return hit.data;
  const [img] = await sql<{ data: Buffer; width: number | null; mime: string }[]>`select data, width, mime from images where id = ${id}`;
  if (!img || img.mime === "image/gif" || (img.width && img.width <= w)) return null;
  const out = await sharp(img.data, { limitInputPixels: 50_000_000 }).resize({ width: w, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  await sql`insert into image_variants (image_id, w, data) values (${id}, ${w}, ${out}) on conflict do nothing`;
  return out;
}

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound();
  // Payment receipts and unpublished review photos are private.
  const [receipt] = await sql`
    select 1 from orders where receipt_image_id = ${id}
    union all select 1 from subscription_requests where receipt_image_id = ${id}
    union all select 1 from reviews where image_id = ${id} and status <> 'published' limit 1`;
  // Only the store's own signed-in merchant may see them, never cached by shared caches.
  let privateImage = false;
  if (receipt) {
    const me = await getMerchant();
    const [own] = me ? await sql`select 1 from images where id = ${id} and store_id = ${me.store.id}` : [];
    if (!own) return notFound();
    privateImage = true;
  }
  const w = Number(new URL(req.url).searchParams.get("w"));
  const width = WIDTHS.has(w) ? w : 0;

  // Ids never change content, so id (+ width) is the ETag.
  const etag = `"${id}${width ? `-${width}` : ""}"`;
  const base = {
    "Cache-Control": privateImage ? "private, no-store" : "public, max-age=31536000, immutable",
    ETag: etag,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "Cross-Origin-Resource-Policy": "cross-origin",
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: base });

  if (width) {
    const small = await variant(id, width).catch(() => null);
    if (small)
      return new Response(new Uint8Array(small), { headers: { ...base, "Content-Type": "image/webp", "Content-Length": String(small.length) } });
  }
  const [img] = await sql<{ data: Buffer; mime: string }[]>`select data, mime from images where id = ${id}`;
  if (!img) return notFound();
  return new Response(new Uint8Array(img.data), {
    // Only ever serve a raster image type; anything else (e.g. SVG/HTML) is sent as opaque bytes.
    headers: { ...base, "Content-Type": SAFE_TYPES.has(img.mime) ? img.mime : "application/octet-stream", "Content-Length": String(img.data.length) },
  });
}
