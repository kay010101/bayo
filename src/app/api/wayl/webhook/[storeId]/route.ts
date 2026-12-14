import { getStoreById, sql } from "@/lib/db";
import { verifyWaylSignature } from "@/lib/wayl";

const MAX_BODY = 64 * 1024;
const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

const STATUS_MAP: Record<string, "paid" | "pending" | "failed"> = {
  complete: "paid",
  completed: "paid",
  delivered: "paid",
  paid: "paid",
  processing: "pending",
  pending: "pending",
  created: "pending",
  cancelled: "failed",
  canceled: "failed",
  rejected: "failed",
  returned: "failed",
  failed: "failed",
  expired: "failed",
};

// Wayl calls this when a payment link changes status. Body is verified with the store's webhook secret.
export async function POST(req: Request, ctx: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await ctx.params;
  const store = await getStoreById(storeId); // null for a malformed id too
  if (!store) return text("not found", 404);

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return text("too large", 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return text("too large", 413);
  if (!verifyWaylSignature(raw, req.headers.get("x-wayl-signature-256"), store.wayl_webhook_secret))
    return text("bad signature", 401);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return text("bad json", 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return text("bad json", 400);
  }
  const data =
    body.data && typeof body.data === "object" && !Array.isArray(body.data) ? (body.data as Record<string, unknown>) : body;
  const ref = String(data.referenceId ?? body.referenceId ?? "").trim();
  const status = String(data.status ?? body.status ?? "").trim().toLowerCase();
  const paymentStatus = STATUS_MAP[status];

  // Unknown refs, unknown statuses: acknowledge with 200 so Wayl stops retrying, change nothing.
  if (!ref || ref.length > 32 || !paymentStatus) return Response.json({ ok: true, ignored: true });

  // If Wayl reports an amount, it must match the order total before we mark it paid.
  const rawTotal = data.total ?? data.amount;
  const reported = rawTotal === undefined || rawTotal === null || rawTotal === "" ? null : Number(rawTotal);

  // Idempotent and order-safe: repeated or out-of-order deliveries never move a paid order back,
  // and a late "pending" never overrides a final paid/failed state. Only a return can undo "paid".
  const guard =
    paymentStatus === "pending"
      ? sql`and payment_status not in ('paid', 'failed')`
      : paymentStatus === "failed"
        ? status === "returned"
          ? sql``
          : sql`and payment_status <> 'paid'`
        : reported !== null && Number.isFinite(reported)
          ? sql`and total = ${Math.round(reported)}`
          : sql``;
  const updated = await sql<{ id: string }[]>`
    update orders set payment_status = ${paymentStatus}
    where store_id = ${store.id} and ref = ${ref} and payment_method = 'wayl'
      and payment_status <> ${paymentStatus} ${guard}
    returning id`;
  return Response.json({ ok: true, changed: updated.length > 0 });
}
