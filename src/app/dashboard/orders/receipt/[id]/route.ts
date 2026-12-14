import { getMerchant } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";

// The transfer receipt of one order, for the merchant who owns it only (receipts can show names and account numbers).
// [id] is the ORDER id; the image is looked up through the order, scoped by the signed-in merchant's store.

const notFound = () =>
  new Response("not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const SAFE_TYPES = new Set(["image/webp", "image/jpeg", "image/png", "image/gif", "image/avif"]);

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getMerchant();
  if (!me) return notFound();
  const { id } = await ctx.params;
  if (!isUuid(id)) return notFound();
  const [img] = await sql<{ data: Buffer; mime: string }[]>`
    select i.data, i.mime from orders o join images i on i.id = o.receipt_image_id
    where o.id = ${id} and o.store_id = ${me.store.id} and i.store_id = ${me.store.id}`;
  if (!img) return notFound();
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": SAFE_TYPES.has(img.mime) ? img.mime : "application/octet-stream",
      "Content-Length": String(img.data.length),
      // Private and short-lived: a replaced receipt keeps the same URL.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
