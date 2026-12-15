import { createHmac } from "node:crypto";
import { appSecret } from "@/lib/auth";
import { sql, type TransferAccount } from "@/lib/db";

// Bayo's OWN subscription payments (merchants paying Bayo), shared by the billing page, the platform Wayl
// webhook (/api/wayl/platform) and the admin requests page. Server-only: never import from a client component.

export const BILLING_MONTHS = [1, 3, 6, 12] as const;
export type BillingPlan = "basic" | "pro";

export type SubscriptionRequest = {
  id: string;
  store_id: string;
  plan: BillingPlan;
  months: number;
  amount: number;
  method: "wayl" | "transfer";
  status: "pending" | "paid" | "failed" | "rejected" | "cancelled";
  wayl_ref: string | null;
  wayl_url: string | null;
  receipt_image_id: string | null;
  created_at: Date;
  decided_at: Date | null;
};

/** Wayl for Bayo's own payments is on only when the platform token is set. */
export function platformWayl(): { token: string; env: "test" | "live" } | null {
  const token = (process.env.WAYL_PLATFORM_TOKEN ?? "").trim();
  if (!token) return null;
  return { token, env: process.env.WAYL_PLATFORM_ENV === "test" ? "test" : "live" };
}

/** The secret Wayl signs platform webhooks with: the env value, or one derived from APP_SECRET. */
export function platformWebhookSecret(): string {
  const env = (process.env.WAYL_PLATFORM_WEBHOOK_SECRET ?? "").trim();
  if (env) return env;
  return createHmac("sha256", appSecret()).update("bayo:wayl-platform-webhook").digest("hex");
}

const KINDS = new Set<TransferAccount["kind"]>(["zaincash", "fib", "qi", "asiahawala", "bank"]);

/** Bayo's own transfer accounts from BAYO_TRANSFER_ACCOUNTS (a JSON array shaped like a store's transfer_accounts). */
export function bayoTransferAccounts(): TransferAccount[] {
  const raw = process.env.BAYO_TRANSFER_ACCOUNTS;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
      .map((a) => ({
        kind: (KINDS.has(a.kind as TransferAccount["kind"]) ? a.kind : "bank") as TransferAccount["kind"],
        name: String(a.name ?? "").slice(0, 80),
        number: String(a.number ?? "").slice(0, 60),
      }))
      .filter((a) => a.number)
      .slice(0, 6);
  } catch {
    console.error("BAYO_TRANSFER_ACCOUNTS is not valid JSON");
    return [];
  }
}

export type SettleResult = "paid" | "already" | "refused" | "missing";

/**
 * Marks a request paid and extends the store's plan, in one transaction. Used by the platform Wayl webhook and by
 * the admin approving a transfer receipt. Idempotent: a request that is already paid is never counted twice.
 * `from` lists the request statuses that may still become paid.
 */
export async function settleRequest(
  id: string,
  opts: { method: "wayl" | "transfer"; adminId: string | null; from: SubscriptionRequest["status"][]; amount?: number },
): Promise<{ result: SettleResult; request?: SubscriptionRequest }> {
  return sql.begin(async (tx) => {
    const [r] = await tx<SubscriptionRequest[]>`select * from subscription_requests where id = ${id} for update`;
    if (!r || r.method !== opts.method) return { result: "missing" as const };
    if (r.status === "paid") return { result: "already" as const, request: r };
    if (!opts.from.includes(r.status)) return { result: "refused" as const, request: r };
    if (opts.amount !== undefined && opts.amount !== r.amount) return { result: "refused" as const, request: r };
    await tx`update subscription_requests set status = 'paid', decided_at = now() where id = ${r.id}`;
    // No note: the admin payments list shows the method (wayl / transfer); a self-serve payment is one whose
    // request exists in subscription_requests. (The note used to be the English word "self-serve".)
    await tx`insert into subscription_payments (store_id, plan, months, amount, method, note, admin_id)
             values (${r.store_id}, ${r.plan}, ${r.months}, ${r.amount}, ${opts.method}, '', ${opts.adminId})`;
    // The paid months start when what the store already has ends: a running paid plan, or the rest of a trial
    // (paying on day 3 of a 14-day trial keeps the 11 days). Never earlier than now.
    await tx`update stores set plan = ${r.plan},
               plan_ends_at = greatest(
                 now(),
                 coalesce(plan_ends_at, now()),
                 case when plan = 'trial' then coalesce(trial_ends_at, now()) else now() end
               ) + make_interval(months => ${r.months})
             where id = ${r.store_id}`;
    return { result: "paid" as const, request: { ...r, status: "paid" as const } };
  });
}
