import { getMerchant } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";

// The receipt of one of the signed-in merchant's own subscription requests. [id] is the REQUEST id.
// Private: receipts can show names and account numbers.

const notFound = () =>
  new Response("not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const SAFE_TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/gif", "image/avif"]);

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getMerchant();
  if (!me) return notFound();
  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound();
  const [img] = await sql<{ data: Buffer; mime: string }[]>`
    select i.data, i.mime from subscription_requests r join images i on i.id = r.receipt_image_id
    where r.id = ${id} and r.store_id = ${me.store.id} and i.store_id = ${me.store.id}`;
  if (!img) return notFound();
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": SAFE_TYPES.has(img.mime) ? img.mime : "application/octet-stream",
      "Content-Length": String(img.data.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
