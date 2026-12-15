import { isUuid, sql } from "@/lib/db";
import { verifyWaylSignature } from "@/lib/wayl";
import { platformWebhookSecret, settleRequest } from "@/app/dashboard/billing/platform";

// Wayl calls this when a payment link for a Bayo subscription (merchant → Bayo) changes status.
// The body is signed with the platform webhook secret; referenceId is the subscription_requests id.

const MAX_BODY = 64 * 1024;
const text = (body: string, status: number) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
const ok = (extra: Record<string, unknown>) => Response.json({ ok: true, ...extra }, { headers: { "Cache-Control": "no-store" } });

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
  failed: "failed",
  expired: "failed",
};

export async function POST(req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return text("too large", 413);
  const raw = await req.text();
  if (raw.length > MAX_BODY) return text("too large", 413);
  if (!verifyWaylSignature(raw, req.headers.get("x-wayl-signature-256"), platformWebhookSecret()))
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
  const next = STATUS_MAP[status];

  // Unknown refs and statuses: 200 so Wayl stops retrying, change nothing.
  if (!isUuid(ref) || !next || next === "pending") return ok({ ignored: true });

  if (next === "failed") {
    // Only an open Wayl request can fail; a paid one never moves back.
    const rows = await sql`update subscription_requests set status = 'failed', decided_at = now()
                           where wayl_ref = ${ref} and method = 'wayl' and status = 'pending' returning id`;
    return ok({ changed: rows.length > 0 });
  }

  const [r] = await sql<{ id: string }[]>`select id from subscription_requests where wayl_ref = ${ref} and method = 'wayl'`;
  if (!r) return ok({ ignored: true });

  // If Wayl reports an amount it must match what we asked for.
  const rawTotal = data.total ?? data.amount;
  const reported = rawTotal === undefined || rawTotal === null || rawTotal === "" ? undefined : Number(rawTotal);
  const amount = reported !== undefined && Number.isFinite(reported) ? Math.round(reported) : undefined;

  // The money was taken, so a link the merchant abandoned (failed/cancelled) is still honored.
  const { result } = await settleRequest(r.id, {
    method: "wayl",
    adminId: null,
    from: ["pending", "failed", "cancelled"],
    amount,
  });
  if (result === "refused") console.error("platform wayl: refused paid webhook for request", r.id, "(amount mismatch or rejected)");
  // The dashboard and admin pages render per request, so nothing needs revalidating here.
  return ok({ changed: result === "paid" });
}
