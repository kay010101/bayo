"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { audit, requireAdmin } from "@/lib/admin";
import { isUuid, sql } from "@/lib/db";
import { settleRequest } from "@/app/dashboard/billing/platform";

export type RequestState = { ok?: string; error?: string } | undefined;

function paths(storeId?: string) {
  revalidatePath("/admin", "layout");
  revalidatePath("/admin/requests");
  revalidatePath("/admin/payments");
  if (storeId) revalidatePath(`/admin/stores/${storeId}`);
}

/** The money arrived: mark the transfer request paid and extend the store, in one transaction. */
export async function confirmSubscription(_: RequestState, form: FormData): Promise<RequestState> {
  const admin = await requireAdmin();
  const r = (await getI18n()).m.admin.requests.result;
  const id = String(form.get("id") ?? "");
  if (!isUuid(id)) return { error: r.stale };
  const { result, request } = await settleRequest(id, { method: "transfer", adminId: admin.id, from: ["pending"] });
  if (result !== "paid" || !request) return { error: r.stale };
  // Target is the store, so the activity log links to it; the request id rides in the detail.
  await audit(admin.id, "confirm_subscription", "store", request.store_id, {
    request_id: id,
    plan: request.plan,
    months: request.months,
    amount: request.amount,
  });
  paths(request.store_id);
  // The row leaves the pending list (and its own message with it): say it on the page instead.
  redirect("/admin/requests?done=confirmed");
}

/** Not paid (or wrong amount): close the request with an optional reason the merchant sees. */
export async function rejectSubscription(_: RequestState, form: FormData): Promise<RequestState> {
  const admin = await requireAdmin();
  const r = (await getI18n()).m.admin.requests.result;
  const id = String(form.get("id") ?? "");
  const reason = String(form.get("reason") ?? "").trim().slice(0, 200);
  if (!isUuid(id)) return { error: r.stale };
  const [row] = await sql<{ store_id: string }[]>`
    update subscription_requests set status = 'rejected', decided_at = now()
    where id = ${id} and status = 'pending' and method = 'transfer'
    returning store_id`;
  if (!row) return { error: r.stale };
  // The reason lives in the audit log; the merchant's billing page reads it from there.
  await audit(admin.id, "reject_subscription", "store", row.store_id, { request_id: id, reason });
  paths(row.store_id);
  redirect("/admin/requests?done=rejected");
}
