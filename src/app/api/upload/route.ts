import sharp from "sharp";
import { getMerchant } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getI18n } from "@/i18n/server";

const MAX_BYTES = 12 * 1024 * 1024;
/** Decompression-bomb guard: refuse to decode anything bigger than ~50 MP (a 48 MP phone photo still fits). */
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 12_000;
/** Formats we decode. Sniffed from the bytes, never from the file name or the browser's type. No SVG/PDF. */
const ALLOWED = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);
/** Per-store upload budget. */
const WINDOW_MIN = 10;
const WINDOW_MAX = 60;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Trial storage: images live in Postgres as compressed WebP. Swap for R2 later behind this route.
export async function POST(req: Request) {
  const { m } = await getI18n();
  const me = await getMerchant();
  if (!me) return json({ error: m.common.upload.signIn }, 401);
  const storeId = me.store.id;

  // Reject obviously huge bodies before buffering them.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES + 256 * 1024) return json({ error: m.common.upload.tooBig }, 413);

  const [{ recent }] = await sql<{ recent: number }[]>`
    select count(*)::int as recent from images
    where store_id = ${storeId} and created_at > now() - make_interval(mins => ${WINDOW_MIN})
      -- customer review photos and payment receipts don't use up the merchant's upload budget
      and not exists (select 1 from reviews r where r.image_id = images.id)
      and not exists (select 1 from orders o where o.receipt_image_id = images.id)`;
  if (recent >= WINDOW_MAX) return json({ error: m.merchant.upload.tooMany }, 429);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: m.common.upload.noFile }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return json({ error: m.common.upload.noFile }, 400);
  if (file.size > MAX_BYTES) return json({ error: m.common.upload.tooBig }, 413);
  const kind = form.get("kind") === "logo" ? "logo" : "photo";

  const input = Buffer.from(await file.arrayBuffer());
  const opts = { limitInputPixels: MAX_PIXELS, animated: false, sequentialRead: true } as const;

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    // Header-only read (no pixel decode), so no pixel limit here: we check the size ourselves below.
    meta = await sharp(input, { limitInputPixels: false }).metadata();
  } catch {
    return json({ error: m.common.upload.unreadable }, 422);
  }
  if (!meta.format || !ALLOWED.has(meta.format)) return json({ error: m.common.upload.unreadable }, 415);
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (!w || !h) return json({ error: m.common.upload.unreadable }, 422);
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) return json({ error: m.merchant.upload.tooLarge }, 413);

  try {
    const side = kind === "logo" ? 512 : 1400;
    // rotate() applies the EXIF orientation; re-encoding drops all metadata (EXIF, GPS, ICC comments).
    const { data, info } = await sharp(input, opts)
      .rotate()
      .resize(side, side, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    const [row] = await sql<{ id: string }[]>`
      insert into images (store_id, data, mime, width, height)
      values (${storeId}, ${data}, ${"image/webp"}, ${info.width}, ${info.height})
      returning id`;
    return json({ id: row.id });
  } catch (err) {
    console.error("upload failed:", err instanceof Error ? err.message : "unknown");
    return json({ error: m.common.upload.unreadable }, 422);
  }
}
