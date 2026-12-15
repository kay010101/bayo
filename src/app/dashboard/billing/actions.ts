"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { f } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { requireStore } from "@/lib/auth";
import { isUuid, sql } from "@/lib/db";
import { getSettings } from "@/lib/platform";
import { createWaylLink } from "@/lib/wayl";
import { BILLING_MONTHS, platformWayl, platformWebhookSecret, type BillingPlan } from "./platform";

export type BillingState = { error?: string } | undefined;

/** Requests a store may open per hour (Wayl links and receipts together). */
const HOURLY_MAX = 10;

async function isOwner(uid: string) {
  const [u] = await sql<{ role: string }[]>`select role from users where id = ${uid}`;
  return !!u && u.role !== "staff";
}

/** Public base URL for Wayl callbacks: APP_URL, else this request's own origin. */
async function baseUrl() {
  const env = (process.env.APP_URL ?? "").replace(/\/+$/, "");
  if (env) return env;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Plan + months from a form, checked against the allowed values. */
function readChoice(form: FormData): { plan: BillingPlan; months: number } | { error: "plan" | "months" } {
  const plan = String(form.get("plan") ?? "");
  const months = Number(form.get("months"));
  if (plan !== "basic" && plan !== "pro") return { error: "plan" };
  if (!(BILLING_MONTHS as readonly number[]).includes(months)) return { error: "months" };
  return { plan, months };
}

/** Online payment: open a request, create a Wayl link for it and send the merchant there. */
export async function startWaylPayment(_: BillingState, form: FormData): Promise<BillingState> {
  const { session, store } = await requireStore();
  const { m } = await getI18n();
  const t = m.dashboard.billing;
  if (!(await isOwner(session.uid))) return { error: t.ownerOnly };
  const wayl = platformWayl();
  if (!wayl) return { error: t.errors.unavailable };

  const choice = readChoice(form);
  if ("error" in choice) return { error: t.errors[choice.error] };
  const settings = await getSettings();
  const price = choice.plan === "pro" ? settings.price_pro : settings.price_basic;
  const amount = price * choice.months;
  if (!Number.isSafeInteger(amount) || amount <= 0) return { error: t.errors.unavailable };

  const [{ recent }] = await sql<{ recent: number }[]>`
    select count(*)::int as recent from subscription_requests
    where store_id = ${store.id} and created_at > now() - interval '1 hour'`;
  if (recent >= HOURLY_MAX) return { error: t.errors.tooMany };

  const [req] = await sql<{ id: string }[]>`
    insert into subscription_requests (store_id, plan, months, amount, method)
    values (${store.id}, ${choice.plan}, ${choice.months}, ${amount}, 'wayl')
    returning id`;
  await sql`update subscription_requests set wayl_ref = ${req.id} where id = ${req.id}`;

  const base = await baseUrl();
  const plan = m.common.plans[choice.plan] ?? choice.plan;
  const link = await createWaylLink({
    token: wayl.token,
    env: wayl.env,
    referenceId: req.id,
    total: amount,
    lineItem: [{ label: `Bayo ${plan} × ${choice.months}`, amount, type: "increase" }],
    webhookUrl: `${base}/api/wayl/platform`,
    webhookSecret: platformWebhookSecret(),
    redirectionUrl: `${base}/dashboard/billing?paid=1`,
  });
  if ("error" in link) {
    await sql`update subscription_requests set status = 'failed', decided_at = now() where id = ${req.id}`;
    revalidatePath("/dashboard/billing");
    return { error: f(t.pay.waylFailed, { error: link.error }) };
  }
  await sql`update subscription_requests set wayl_url = ${link.url} where id = ${req.id}`;
  redirect(link.url);
}

/** The merchant withdraws a request that is still waiting (a receipt under review, or an unpaid Wayl link). */
export async function cancelRequest(form: FormData) {
  const { session, store } = await requireStore();
  if (!(await isOwner(session.uid))) return;
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return;
  const [r] = await sql<{ receipt_image_id: string | null }[]>`
    update subscription_requests set status = 'cancelled', decided_at = now()
    where id = ${id} and store_id = ${store.id} and status = 'pending'
    returning receipt_image_id`;
  // A withdrawn receipt is not kept (the column goes null through the foreign key).
  if (r?.receipt_image_id) await sql`delete from images where id = ${r.receipt_image_id} and store_id = ${store.id}`;
  revalidatePath("/dashboard/billing");
  revalidatePath("/admin/requests");
}
