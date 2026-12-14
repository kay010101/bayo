import { getStoreById, sql } from "@/lib/db";
import { verifyWaylSignature } from "@/lib/wayl";

// Wayl calls this when a payment link changes status. Body is verified with the store's webhook secret.
export async function POST(req: Request, ctx: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(storeId)) return new Response("not found", { status: 404 });
  const store = await getStoreById(storeId);
  if (!store) return new Response("not found", { status: 404 });

  const raw = await req.text();
  if (!verifyWaylSignature(raw, req.headers.get("x-wayl-signature-256"), store.wayl_webhook_secret))
    return new Response("bad signature", { status: 401 });

  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("bad json", { status: 400 });
  }
  const data = (body.data as Record<string, unknown>) ?? body;
  const ref = String(data.referenceId ?? body.referenceId ?? "");
  const status = String(data.status ?? body.status ?? "");

  const map: Record<string, string> = {
    Complete: "paid",
    Delivered: "paid",
    Processing: "pending",
    Pending: "pending",
    Created: "pending",
    Cancelled: "failed",
    Rejected: "failed",
    Returned: "failed",
  };
  const paymentStatus = map[status];
  if (ref && paymentStatus) {
    await sql`update orders set payment_status = ${paymentStatus} where store_id = ${store.id} and ref = ${ref}`;
  }
  return Response.json({ ok: true });
}
