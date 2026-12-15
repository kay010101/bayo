import sharp, { type OutputInfo } from "sharp";
import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { getMerchant } from "@/lib/auth";
import { sql } from "@/lib/db";
import { getSettings } from "@/lib/platform";
import { BILLING_MONTHS } from "../platform";

// Bank/wallet transfer to Bayo: the merchant sends plan + months + a receipt photo, we open a pending request.
// A route handler (not a server action) because receipt photos are often over the 1 MB server-action body limit.
// Same image safety as /api/upload: size caps, format sniffed from the bytes, pixel limit, re-encoded to WebP.

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 12_000;
const OUT_SIDE = 1600;
const ALLOWED = new Set(["jpeg", "png", "webp", "gif", "avif", "heif"]);
const HOURLY_MAX = 10;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const { m } = await getI18n();
  const t = m.dashboard.billing;
  const e = t.errors;
  const me = await getMerchant();
  if (!me) return json({ error: m.common.upload.signIn }, 401);

  // Same-origin only (the session cookie is SameSite=Lax already; this also stops same-site subdomain posts).
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin && origin !== (process.env.APP_URL ?? "").replace(/\/+$/, ""))
    return json({ error: e.failed }, 403);

  const [u] = await sql<{ role: string }[]>`select role from users where id = ${me.session.uid}`;
  if (!u || u.role === "staff") return json({ error: t.ownerOnly }, 403);
  const storeId = me.store.id;

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES + 256 * 1024) return json({ error: e.tooBig }, 413);

  const [{ recent, open }] = await sql<{ recent: number; open: number }[]>`
    select count(*) filter (where created_at > now() - interval '1 hour')::int as recent,
           count(*) filter (where method = 'transfer' and status = 'pending')::int as open
    from subscription_requests where store_id = ${storeId}`;
  if (open > 0) return json({ error: e.pendingExists }, 409);
  if (recent >= HOURLY_MAX) return json({ error: e.tooMany }, 429);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: e.noFile }, 400);
  }
  const plan = String(form.get("plan") ?? "");
  const months = Number(form.get("months"));
  if (plan !== "basic" && plan !== "pro") return json({ error: e.plan, field: "plan" }, 400);
  if (!(BILLING_MONTHS as readonly number[]).includes(months)) return json({ error: e.months, field: "months" }, 400);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return json({ error: e.noFile, field: "file" }, 400);
  if (file.size > MAX_BYTES) return json({ error: e.tooBig, field: "file" }, 413);

  const settings = await getSettings();
  const amount = (plan === "pro" ? settings.price_pro : settings.price_basic) * months;
  if (!Number.isSafeInteger(amount) || amount <= 0) return json({ error: e.unavailable }, 400);

  const input = Buffer.from(await file.arrayBuffer());
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    // Header-only read: the pixel size is checked below before any decode.
    meta = await sharp(input, { limitInputPixels: false }).metadata();
  } catch {
    return json({ error: e.unreadable, field: "file" }, 422);
  }
  if (!meta.format || !ALLOWED.has(meta.format)) return json({ error: e.unreadable, field: "file" }, 415);
  const w = meta.width ?? 0;
  const h = meta.height ?? 0;
  if (!w || !h) return json({ error: e.unreadable, field: "file" }, 422);
  if (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS) return json({ error: e.tooLarge, field: "file" }, 413);

  let out: { data: Buffer; info: OutputInfo };
  try {
    // rotate() applies EXIF orientation; re-encoding to WebP drops all metadata (EXIF, GPS).
    out = await sharp(input, { limitInputPixels: MAX_PIXELS, animated: false, sequentialRead: true })
      .rotate()
      .resize(OUT_SIDE, OUT_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
  } catch (err) {
    console.error("billing receipt decode failed:", err instanceof Error ? err.message : "unknown");
    return json({ error: e.unreadable, field: "file" }, 422);
  }

  try {
    const created = await sql.begin(async (tx) => {
      // Lock the store's row so two uploads at once can't both open a pending request.
      await tx`select id from stores where id = ${storeId} for update`;
      const [busy] = await tx`select 1 from subscription_requests
                              where store_id = ${storeId} and method = 'transfer' and status = 'pending' limit 1`;
      if (busy) return false;
      const [img] = await tx<{ id: string }[]>`
        insert into images (store_id, data, mime, width, height)
        values (${storeId}, ${out.data}, ${"image/webp"}, ${out.info.width}, ${out.info.height})
        returning id`;
      await tx`insert into subscription_requests (store_id, plan, months, amount, method, receipt_image_id)
               values (${storeId}, ${plan}, ${months}, ${amount}, 'transfer', ${img.id})`;
      return true;
    });
    if (!created) return json({ error: e.pendingExists }, 409);
  } catch (err) {
    console.error("billing receipt save failed:", err instanceof Error ? err.message : "unknown");
    return json({ error: e.failed }, 500);
  }
  revalidatePath("/dashboard/billing");
  revalidatePath("/admin", "layout");
  return json({ ok: true });
}
